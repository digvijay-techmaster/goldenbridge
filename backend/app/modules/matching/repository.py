"""All the SQL for the blood-matching steps lives here (and only here)."""
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

LOCK_EMERGENCY = """
    SELECT request_id, state, matched_hospital_id
    FROM emergency_requests WHERE request_id = :request_id
    FOR UPDATE
"""

GET_EMERGENCY = "SELECT request_id, state FROM emergency_requests WHERE request_id = :request_id"

SET_EMERGENCY_STATE = "UPDATE emergency_requests SET state = :state WHERE request_id = :request_id"

INSERT_BLOOD_REQUEST = """
    INSERT INTO blood_requests (emergency_request_id, blood_group, units_needed, state)
    VALUES (:request_id, :blood_group, :units_needed, 'matching')
    RETURNING blood_request_id
"""

SET_BLOOD_REQUEST_STATE = "UPDATE blood_requests SET state = :state WHERE blood_request_id = :blood_request_id"

FIND_BLOOD_REQUEST = """
    SELECT blood_request_id, blood_group, units_needed, state
    FROM blood_requests WHERE emergency_request_id = :request_id
"""

# Step 1: hard filters (who is allowed at all).  Step 2: score the rest and keep the best.
# FOR UPDATE ... SKIP LOCKED: if another request is choosing donors at this very moment,
# the donors it has locked are skipped, so two cases never claim the same donor.
FIND_DONORS = """
    WITH target AS (
        SELECT COALESCE(h.location, e.location) AS pt
        FROM emergency_requests AS e
        LEFT JOIN hospitals AS h ON h.hospital_id = e.matched_hospital_id
        WHERE e.request_id = :request_id
    ),
    history AS (
        SELECT donor_id,
               count(*) FILTER (WHERE outcome = 'accepted') AS accepted,
               count(*) AS total
        FROM donor_history
        GROUP BY donor_id
    )
    SELECT d.donor_id,
           round((ST_Distance(d.approx_location, t.pt) / 1000)::numeric, 2)::float8 AS distance_km,
           (  CAST(:w_distance AS double precision)
                * GREATEST(0.0, 1.0 - ST_Distance(d.approx_location, t.pt)
                                      / CAST(:radius_m AS double precision))
            + CAST(:w_response AS double precision)
                * (COALESCE(hs.accepted, 0) + 1.0) / (COALESCE(hs.total, 0) + 2.0)
            + CAST(:w_readiness AS double precision)
                * LEAST(1.0, CASE WHEN d.last_donation_date IS NULL THEN 1.0
                                  ELSE (current_date - d.last_donation_date
                                        - CAST(:gap_days AS integer)) / 90.0 END)
            + CAST(:w_exact AS double precision)
                * CASE WHEN d.blood_group = :blood_group THEN 1.0 ELSE 0.0 END
           ) AS score
    FROM donors AS d
    CROSS JOIN target AS t
    LEFT JOIN history AS hs ON hs.donor_id = d.donor_id
    WHERE d.verified_flag
      AND d.available_flag
      AND d.blood_group = ANY (CAST(:groups AS text[]))
      AND (d.last_donation_date IS NULL
           OR d.last_donation_date <= current_date - CAST(:gap_days AS integer))
      AND ST_DWithin(d.approx_location, t.pt, CAST(:radius_m AS double precision))
      AND NOT EXISTS (SELECT 1
                      FROM match_candidates AS mc
                      JOIN blood_requests AS br ON br.blood_request_id = mc.blood_request_id
                      WHERE mc.donor_id = d.donor_id
                        AND mc.state IN ('queued', 'notified', 'accepted')
                        AND br.state IN ('open', 'matching'))
      AND NOT EXISTS (SELECT 1 FROM match_candidates AS mc2
                      WHERE mc2.donor_id = d.donor_id
                        AND mc2.blood_request_id = :blood_request_id)
    ORDER BY score DESC, d.donor_id
    LIMIT :limit
    FOR UPDATE OF d SKIP LOCKED
"""

INSERT_CANDIDATE = """
    INSERT INTO match_candidates (blood_request_id, donor_id, rank, state)
    VALUES (:blood_request_id, :donor_id, :rank, 'queued')
    RETURNING match_id
"""

ACTIVATE_CANDIDATE = """
    UPDATE match_candidates
    SET state = 'notified', notified_at = now(),
        expires_at = now() + make_interval(mins => CAST(:timeout_min AS integer))
    WHERE match_id = :match_id
    RETURNING expires_at
"""

COUNT_QUEUED = """
    SELECT count(*) AS n FROM match_candidates
    WHERE blood_request_id = :blood_request_id AND state = 'queued'
"""

NEXT_QUEUED = """
    SELECT match_id, donor_id FROM match_candidates
    WHERE blood_request_id = :blood_request_id AND state = 'queued'
    ORDER BY CASE rank WHEN 'primary' THEN 0 WHEN 'standby1' THEN 1 ELSE 2 END, match_id
    LIMIT 1
    FOR UPDATE
"""

LOCK_CANDIDATE = """
    SELECT mc.match_id, mc.blood_request_id, mc.donor_id, mc.state,
           br.emergency_request_id, br.blood_group
    FROM match_candidates AS mc
    JOIN blood_requests AS br ON br.blood_request_id = mc.blood_request_id
    WHERE mc.match_id = :match_id
    FOR UPDATE OF mc
"""

SET_CANDIDATE_STATE = "UPDATE match_candidates SET state = :state WHERE match_id = :match_id"

# When one donor accepts, everyone still waiting is released.
RELEASE_OTHERS = """
    UPDATE match_candidates SET state = 'expired'
    WHERE blood_request_id = :blood_request_id
      AND state IN ('queued', 'notified')
      AND match_id <> :match_id
    RETURNING match_id
"""

INSERT_HISTORY = """
    INSERT INTO donor_history (donor_id, match_id, outcome, responded_at)
    VALUES (:donor_id, :match_id, :outcome, now())
"""

GET_DONOR_PHONE = """
    SELECT u.phone FROM donors AS d JOIN users AS u ON u.user_id = d.user_id
    WHERE d.donor_id = :donor_id
"""

GET_HOSPITAL = """
    SELECT h.name, h.contact_phone
    FROM emergency_requests AS e JOIN hospitals AS h ON h.hospital_id = e.matched_hospital_id
    WHERE e.request_id = :request_id
"""

# What hospital staff may see. The phone number appears only for the donor who accepted.
LIST_CANDIDATES = """
    SELECT mc.match_id, mc.rank, mc.state, mc.donor_id, mc.expires_at,
           GREATEST(1, round(ST_Distance(d.approx_location,
                                         COALESCE(h.location, e.location)) / 1000))::int
               AS approx_distance_km,
           CASE WHEN mc.state = 'accepted' THEN u.phone END AS donor_phone
    FROM match_candidates AS mc
    JOIN blood_requests AS br ON br.blood_request_id = mc.blood_request_id
    JOIN emergency_requests AS e ON e.request_id = br.emergency_request_id
    LEFT JOIN hospitals AS h ON h.hospital_id = e.matched_hospital_id
    JOIN donors AS d ON d.donor_id = mc.donor_id
    LEFT JOIN users AS u ON u.user_id = d.user_id
    WHERE mc.blood_request_id = :blood_request_id
    ORDER BY mc.match_id
"""


async def _rows(conn: AsyncConnection, sql: str, params: dict) -> list[dict]:
    result = await conn.execute(text(sql), params)
    return [dict(row) for row in result.mappings().all()]


async def _first(conn: AsyncConnection, sql: str, params: dict) -> dict | None:
    result = await conn.execute(text(sql), params)
    row = result.mappings().first()
    return dict(row) if row else None


async def lock_emergency(conn, request_id: int) -> dict | None:
    return await _first(conn, LOCK_EMERGENCY, {"request_id": request_id})


async def get_emergency(conn, request_id: int) -> dict | None:
    return await _first(conn, GET_EMERGENCY, {"request_id": request_id})


async def set_emergency_state(conn, request_id: int, state: str) -> None:
    await conn.execute(text(SET_EMERGENCY_STATE), {"request_id": request_id, "state": state})


async def insert_blood_request(conn, request_id: int, blood_group: str, units_needed: int) -> int:
    result = await conn.execute(
        text(INSERT_BLOOD_REQUEST),
        {"request_id": request_id, "blood_group": blood_group, "units_needed": units_needed},
    )
    return result.scalar_one()


async def set_blood_request_state(conn, blood_request_id: int, state: str) -> None:
    await conn.execute(
        text(SET_BLOOD_REQUEST_STATE), {"blood_request_id": blood_request_id, "state": state}
    )


async def find_blood_request(conn, request_id: int) -> dict | None:
    return await _first(conn, FIND_BLOOD_REQUEST, {"request_id": request_id})


async def find_donors(conn, params: dict) -> list[dict]:
    return await _rows(conn, FIND_DONORS, params)


async def insert_candidate(conn, blood_request_id: int, donor_id: int, rank: str) -> int:
    result = await conn.execute(
        text(INSERT_CANDIDATE),
        {"blood_request_id": blood_request_id, "donor_id": donor_id, "rank": rank},
    )
    return result.scalar_one()


async def activate_candidate(conn, match_id: int, timeout_min: int) -> None:
    await conn.execute(text(ACTIVATE_CANDIDATE), {"match_id": match_id, "timeout_min": timeout_min})


async def count_queued(conn, blood_request_id: int) -> int:
    row = await _first(conn, COUNT_QUEUED, {"blood_request_id": blood_request_id})
    return int(row["n"])


async def next_queued(conn, blood_request_id: int) -> dict | None:
    return await _first(conn, NEXT_QUEUED, {"blood_request_id": blood_request_id})


async def lock_candidate(conn, match_id: int) -> dict | None:
    return await _first(conn, LOCK_CANDIDATE, {"match_id": match_id})


async def set_candidate_state(conn, match_id: int, state: str) -> None:
    await conn.execute(text(SET_CANDIDATE_STATE), {"match_id": match_id, "state": state})


async def release_others(conn, blood_request_id: int, match_id: int) -> int:
    rows = await _rows(conn, RELEASE_OTHERS, {"blood_request_id": blood_request_id, "match_id": match_id})
    return len(rows)


async def insert_history(conn, donor_id: int, match_id: int, outcome: str) -> None:
    await conn.execute(
        text(INSERT_HISTORY), {"donor_id": donor_id, "match_id": match_id, "outcome": outcome}
    )


async def get_donor_phone(conn, donor_id: int) -> str | None:
    row = await _first(conn, GET_DONOR_PHONE, {"donor_id": donor_id})
    return row["phone"] if row else None


async def get_hospital(conn, request_id: int) -> dict | None:
    return await _first(conn, GET_HOSPITAL, {"request_id": request_id})


async def list_candidates(conn, blood_request_id: int) -> list[dict]:
    return await _rows(conn, LIST_CANDIDATES, {"blood_request_id": blood_request_id})
