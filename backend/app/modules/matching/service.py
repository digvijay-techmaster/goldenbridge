"""The rules for the blood side. No SQL here, and no HTTP here.

The path of one blood request:
  verified -> blood_needed -> donor_notified -> donor_confirmed   (a donor said yes)
                                             -> escalated         (nobody left to ask)
"""
import base64
import hashlib
import hmac

from sqlalchemy.ext.asyncio import AsyncConnection

from app.core.config import settings
from app.core.errors import Forbidden, IllegalState, NotFound
from app.modules.emergencies import repository as emergency_repo
from app.modules.matching import repository
from app.modules.matching.blood_groups import compatible_donor_groups
from app.modules.matching.schemas import (
    BloodRequestCreate,
    BloodRequestResult,
    CandidateView,
    DonorResponse,
    DonorResponseResult,
    VerifyResult,
)
from app.modules.notifications.sender import NotificationSender

RANKS = ["primary", "standby1", "standby2"]
WAITING_STANDBYS = 2  # keep this many donors waiting in line behind the one we asked


# ---------- the secret link each donor gets ----------

def make_response_token(match_id: int) -> str:
    """Only our server can make this token, so nobody can answer for a donor by guessing."""
    digest = hmac.new(
        settings.secret_key.encode(), f"match:{match_id}".encode(), hashlib.sha256
    ).digest()
    return base64.urlsafe_b64encode(digest).decode().rstrip("=")


def token_is_valid(match_id: int, token: str) -> bool:
    return hmac.compare_digest(make_response_token(match_id), token)  # constant-time compare


# ---------- small helpers ----------

def _score_params(request_id: int, blood_request_id: int, blood_group: str, limit: int) -> dict:
    return {
        "request_id": request_id,
        "blood_request_id": blood_request_id,
        "blood_group": blood_group,
        "groups": compatible_donor_groups(blood_group),
        "radius_m": settings.donor_radius_m,
        "gap_days": settings.min_donation_gap_days,
        "w_distance": settings.weight_distance,
        "w_response": settings.weight_response,
        "w_readiness": settings.weight_readiness,
        "w_exact": settings.weight_exact_group,
        "limit": limit,
    }


async def _activate(
    conn: AsyncConnection,
    outbox: list,
    *,
    match_id: int,
    donor_id: int,
    request_id: int,
    blood_group: str,
) -> None:
    """Start the timer for one donor and write the SMS. The SMS is only SENT after commit."""
    await repository.activate_candidate(conn, match_id, settings.donor_timeout_minutes)
    hospital = await repository.get_hospital(conn, request_id)
    phone = await repository.get_donor_phone(conn, donor_id)
    where = hospital["name"] if hospital else "a hospital near you"
    message = (
        f"GoldenBridge: urgent need for {blood_group}-compatible blood at {where}. "
        f"Can you help? You have {settings.donor_timeout_minutes} minutes. "
        f"match_id={match_id} token={make_response_token(match_id)}"
    )
    if phone:
        outbox.append((phone, message))
    await emergency_repo.insert_event(conn, request_id, "donor_notified")


async def _top_up(
    conn: AsyncConnection,
    request_id: int,
    blood_request_id: int,
    blood_group: str,
    want: int = WAITING_STANDBYS,
) -> None:
    """Add donors at the back of the line until `want` are waiting (or no donor is left)."""
    missing = want - await repository.count_queued(conn, blood_request_id)
    if missing <= 0:
        return
    donors = await repository.find_donors(
        conn, _score_params(request_id, blood_request_id, blood_group, missing)
    )
    for donor in donors:
        await repository.insert_candidate(conn, blood_request_id, donor["donor_id"], "standby2")


async def _give_up(conn: AsyncConnection, request_id: int, blood_request_id: int) -> str:
    """Nobody is left to ask. Mark the case so hospital staff take over by phone."""
    await repository.set_blood_request_state(conn, blood_request_id, "expired")
    await repository.set_emergency_state(conn, request_id, "escalated")
    await emergency_repo.insert_event(conn, request_id, "donors_exhausted")
    return (
        "No donor is left to ask. Please contact the hospital blood bank or call 112. "
        "Staff must arrange blood by phone."
    )


# ---------- step 1: staff verify the request ----------

async def verify_emergency(conn: AsyncConnection, request_id: int, decision: str) -> VerifyResult:
    emergency = await repository.lock_emergency(conn, request_id)
    if emergency is None:
        raise NotFound("emergency request not found")
    if emergency["state"] != "matched":
        raise IllegalState(
            f"only a 'matched' request can be verified (this one is '{emergency['state']}')"
        )
    new_state = "verified" if decision == "approved" else "rejected"
    await repository.set_emergency_state(conn, request_id, new_state)
    await emergency_repo.insert_event(conn, request_id, new_state)
    await conn.commit()
    return VerifyResult(request_id=request_id, state=new_state)


# ---------- step 2: hospital says "we need blood" ----------

async def create_blood_request(
    conn: AsyncConnection,
    sender: NotificationSender,
    request_id: int,
    data: BloodRequestCreate,
) -> BloodRequestResult:
    emergency = await repository.lock_emergency(conn, request_id)  # lock: one request at a time
    if emergency is None:
        raise NotFound("emergency request not found")
    if emergency["state"] != "verified":
        raise IllegalState(
            f"blood can only be requested for a 'verified' case (this one is '{emergency['state']}')"
        )

    blood_request_id = await repository.insert_blood_request(
        conn, request_id, data.blood_group, data.units_needed
    )
    await repository.set_emergency_state(conn, request_id, "blood_needed")
    await emergency_repo.insert_event(conn, request_id, "blood_flagged")

    donors = await repository.find_donors(
        conn, _score_params(request_id, blood_request_id, data.blood_group, len(RANKS))
    )
    outbox: list = []
    scores: dict[int, float] = {}

    if not donors:
        message = await _give_up(conn, request_id, blood_request_id)
    else:
        for rank, donor in zip(RANKS, donors):
            match_id = await repository.insert_candidate(
                conn, blood_request_id, donor["donor_id"], rank
            )
            scores[match_id] = round(float(donor["score"]), 3)
        await emergency_repo.insert_event(conn, request_id, "donors_ranked")

        first = await repository.next_queued(conn, blood_request_id)  # the 'primary'
        await _activate(
            conn,
            outbox,
            match_id=first["match_id"],
            donor_id=first["donor_id"],
            request_id=request_id,
            blood_group=data.blood_group,
        )
        await repository.set_emergency_state(conn, request_id, "donor_notified")
        message = f"{len(donors)} donor(s) ranked. The first one has been asked."

    rows = await repository.list_candidates(conn, blood_request_id)
    await conn.commit()  # everything above is saved together, or not at all

    for phone, text_message in outbox:  # only now do we "send" (nothing is sent if commit failed)
        await sender.send(phone, text_message)

    state = "expired" if not donors else "matching"
    return BloodRequestResult(
        blood_request_id=blood_request_id,
        emergency_state="escalated" if not donors else "donor_notified",
        blood_request_state=state,
        blood_group=data.blood_group,
        units_needed=data.units_needed,
        message=message,
        candidates=[CandidateView(score=scores.get(row["match_id"]), **row) for row in rows],
    )


async def get_blood_request(conn: AsyncConnection, request_id: int) -> BloodRequestResult:
    emergency = await repository.get_emergency(conn, request_id)
    if emergency is None:
        raise NotFound("emergency request not found")
    blood_request = await repository.find_blood_request(conn, request_id)
    if blood_request is None:
        raise NotFound("no blood request for this emergency yet")
    rows = await repository.list_candidates(conn, blood_request["blood_request_id"])
    candidates = [CandidateView(**row) for row in rows]  # scores are not stored, so none here
    return BloodRequestResult(
        blood_request_id=blood_request["blood_request_id"],
        emergency_state=emergency["state"],
        blood_request_state=blood_request["state"],
        blood_group=blood_request["blood_group"],
        units_needed=blood_request["units_needed"],
        message="Current status of the blood request.",
        candidates=candidates,
    )


# ---------- step 3: a donor answers ----------

async def respond(
    conn: AsyncConnection,
    sender: NotificationSender,
    match_id: int,
    data: DonorResponse,
) -> DonorResponseResult:
    if not token_is_valid(match_id, data.token):  # check the secret BEFORE touching the database
        raise Forbidden("this link is not valid")

    candidate = await repository.lock_candidate(conn, match_id)
    if candidate is None:
        raise NotFound("match not found")
    if candidate["state"] != "notified":
        raise IllegalState(
            f"this request is no longer waiting for your answer (state: '{candidate['state']}')"
        )

    request_id = candidate["emergency_request_id"]
    blood_request_id = candidate["blood_request_id"]
    blood_group = candidate["blood_group"]
    await repository.lock_emergency(conn, request_id)

    if data.response == "accept":
        await repository.set_candidate_state(conn, match_id, "accepted")
        await repository.insert_history(conn, candidate["donor_id"], match_id, "accepted")
        await emergency_repo.insert_event(conn, request_id, "donor_accepted")
        released = await repository.release_others(conn, blood_request_id, match_id)
        if released:
            await emergency_repo.insert_event(conn, request_id, "standbys_released")
        await repository.set_blood_request_state(conn, blood_request_id, "fulfilled")
        await repository.set_emergency_state(conn, request_id, "donor_confirmed")
        hospital = await repository.get_hospital(conn, request_id)
        await conn.commit()
        return DonorResponseResult(
            match_id=match_id,
            state="accepted",
            message="Thank you. Please go to the hospital now. Carry a photo ID.",
            hospital_name=hospital["name"] if hospital else None,
            hospital_phone=hospital["contact_phone"] if hospital else None,
        )

    # --- decline ---
    await repository.set_candidate_state(conn, match_id, "declined")
    await repository.insert_history(conn, candidate["donor_id"], match_id, "declined")
    await emergency_repo.insert_event(conn, request_id, "donor_declined")

    outbox: list = []
    if await repository.count_queued(conn, blood_request_id) == 0:
        await _top_up(conn, request_id, blood_request_id, blood_group, want=1)
    nxt = await repository.next_queued(conn, blood_request_id)
    if nxt is None:
        await _give_up(conn, request_id, blood_request_id)
    else:
        await _activate(
            conn,
            outbox,
            match_id=nxt["match_id"],
            donor_id=nxt["donor_id"],
            request_id=request_id,
            blood_group=blood_group,
        )
        await emergency_repo.insert_event(conn, request_id, "standby_activated")
        await _top_up(conn, request_id, blood_request_id, blood_group)
    await conn.commit()

    for phone, text_message in outbox:
        await sender.send(phone, text_message)

    return DonorResponseResult(
        match_id=match_id,
        state="declined",
        message="Thank you for answering. We have asked the next donor.",
    )
