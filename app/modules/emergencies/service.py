"""The rules and decisions. No SQL here, and no HTTP here."""
import base64
import hashlib
import hmac

from sqlalchemy.ext.asyncio import AsyncConnection

from app.core.config import settings
from app.modules.emergencies import repository
from app.modules.emergencies.schemas import (
    CaseTypeOut,
    EmergencyCreate,
    EmergencyCreated,
    EmergencyStatus,
    HospitalMatch,
    TimelineEvent,
)

SAFETY_NOTICE = (
    "Call 112 first. GoldenBridge only suggests a hospital. "
    "It does not replace ambulances or doctors."
)


class UnknownCaseType(Exception):
    """The case type the user sent is not in the case_requirements table."""


def make_tracking_token(idempotency_key: str) -> str:
    """The same key always gives the same token, so a retry gets the same link back."""
    digest = hmac.new(
        settings.secret_key.encode(), idempotency_key.encode(), hashlib.sha256
    ).digest()
    return base64.urlsafe_b64encode(digest).decode().rstrip("=")


def hash_token(token: str) -> str:
    """We store only the hash, so a database leak does not leak working links."""
    return hashlib.sha256(token.encode()).hexdigest()


async def list_case_types(conn: AsyncConnection) -> list[CaseTypeOut]:
    return [CaseTypeOut(**row) for row in await repository.list_case_types(conn)]


async def create_emergency(
    conn: AsyncConnection, data: EmergencyCreate
) -> tuple[EmergencyCreated, bool]:
    """Returns (answer, created). created is False when this was a repeat of an earlier request."""
    if not await repository.case_type_exists(conn, data.case_type):
        valid = [item.case_type for item in await list_case_types(conn)]
        raise UnknownCaseType(valid)

    rows = await repository.find_capable_hospitals(
        conn, data.latitude, data.longitude, data.case_type, settings.search_radius_m, limit=3
    )
    matches = [HospitalMatch(**row) for row in rows]
    best = matches[0] if matches else None
    alternates = matches[1:]
    state = "matched" if best else "submitted"

    token = make_tracking_token(data.idempotency_key)
    request_id = await repository.insert_request(
        conn,
        lat=data.latitude, lon=data.longitude, case_type=data.case_type,
        hospital_id=best.hospital_id if best else None,
        contact=data.bystander_contact, state=state,
        key=data.idempotency_key, token_hash=hash_token(token),
    )

    created = request_id is not None
    if created:
        await repository.insert_event(conn, request_id, "submitted")
        if best:
            await repository.insert_event(conn, request_id, "hospital_matched")
    else:  # the same idempotency_key came again: give back the same case
        existing = await repository.find_request_by_key(conn, data.idempotency_key)
        if existing is None:
            raise RuntimeError(
                "Emergency request insert conflicted, but the existing request was not found."
            )
        request_id, state = existing["request_id"], existing["state"]
    await conn.commit()

    if best:
        message = f"Go to {best.name}, about {best.distance_km} km away."
    else:
        message = (
            f"No suitable 24x7 hospital found within {settings.search_radius_m // 1000} km. "
            "Call 112 now."
        )
    answer = EmergencyCreated(
        request_id=request_id, state=state, case_type=data.case_type,
        matched_hospital=best, alternates=alternates,
        distance_basis="straight_line",  # road travel time (OSRM) comes in a later phase
        message=message, safety_notice=SAFETY_NOTICE,
        tracking_token=token, tracking_link=f"/track/{token}",
    )
    return answer, created


async def get_status(conn: AsyncConnection, token: str) -> EmergencyStatus | None:
    row = await repository.find_request_by_token(conn, hash_token(token))
    if row is None:
        return None
    events = await repository.list_events(conn, row["request_id"])
    return EmergencyStatus(**row, timeline=[TimelineEvent(**event) for event in events])