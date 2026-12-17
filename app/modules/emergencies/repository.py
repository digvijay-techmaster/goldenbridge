"""All the SQL for emergencies lives here (and only here)."""
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

# A point on the map built from the longitude and latitude the user sent.
# PostGIS wants LONGITUDE first, then LATITUDE.
POINT = (
    "ST_SetSRID(ST_MakePoint(CAST(:lon AS double precision), "
    "CAST(:lat AS double precision)), 4326)::geography"
)

LIST_CASE_TYPES = "SELECT case_type, description FROM case_requirements ORDER BY case_type"

CASE_TYPE_EXISTS = "SELECT 1 FROM case_requirements WHERE case_type = :case_type"

# Closest 24x7 hospitals that can treat this case type (same idea as section B of queries.sql)
FIND_HOSPITALS = f"""
    SELECT h.hospital_id, h.name, c.trauma_level, c.has_icu, c.specialities,
           ST_Y(h.location::geometry) AS latitude,
           ST_X(h.location::geometry) AS longitude,
           round((ST_Distance(h.location, {POINT}) / 1000)::numeric, 2)::float8 AS distance_km
    FROM hospitals AS h
    JOIN hospital_capabilities AS c ON c.hospital_id = h.hospital_id
    JOIN case_requirements     AS r ON r.case_type = :case_type
    WHERE h.is_24x7
      AND ST_DWithin(h.location, {POINT}, CAST(:radius_m AS double precision))
      AND (r.required_capabilities ->> 'max_trauma_level' IS NULL
           OR c.trauma_level <= (r.required_capabilities ->> 'max_trauma_level')::int)
      AND (COALESCE((r.required_capabilities ->> 'needs_icu')::boolean, false) = false
           OR c.has_icu)
      AND (r.required_capabilities ->> 'speciality' IS NULL
           OR r.required_capabilities ->> 'speciality' = ANY (c.specialities))
    ORDER BY h.location <-> {POINT}
    LIMIT :limit
"""

# If the same idempotency_key arrives twice, the second insert does nothing.
INSERT_REQUEST = f"""
    INSERT INTO emergency_requests
        (case_type, matched_hospital_id, bystander_contact, location, state,
         idempotency_key, tracking_token)
    VALUES
        (:case_type, :hospital_id, :contact, {POINT}, :state, :key, :token_hash)
    ON CONFLICT (idempotency_key) DO NOTHING
    RETURNING request_id
"""

FIND_BY_KEY = "SELECT request_id, state FROM emergency_requests WHERE idempotency_key = :key"

INSERT_EVENT = """
    INSERT INTO request_events (emergency_request_id, event_type)
    VALUES (:request_id, :event_type)
"""

FIND_BY_TOKEN = """
    SELECT e.request_id, e.state, e.case_type, h.name AS matched_hospital
    FROM emergency_requests AS e
    LEFT JOIN hospitals AS h ON h.hospital_id = e.matched_hospital_id
    WHERE e.tracking_token = :token_hash
"""

LIST_EVENTS = """
    SELECT event_type, event_at FROM request_events
    WHERE emergency_request_id = :request_id
    ORDER BY event_at, event_id
"""


async def list_case_types(conn: AsyncConnection) -> list[dict]:
    result = await conn.execute(text(LIST_CASE_TYPES))
    return [dict(row) for row in result.mappings().all()]


async def case_type_exists(conn: AsyncConnection, case_type: str) -> bool:
    result = await conn.execute(text(CASE_TYPE_EXISTS), {"case_type": case_type})
    return result.first() is not None


async def find_capable_hospitals(
    conn: AsyncConnection, lat: float, lon: float, case_type: str, radius_m: float, limit: int = 3
) -> list[dict]:
    result = await conn.execute(
        text(FIND_HOSPITALS),
        {"lat": lat, "lon": lon, "case_type": case_type, "radius_m": float(radius_m), "limit": limit},
    )
    return [dict(row) for row in result.mappings().all()]


async def insert_request(
    conn: AsyncConnection, *, lat: float, lon: float, case_type: str, hospital_id: int | None,
    contact: str | None, state: str, key: str, token_hash: str,
) -> int | None:
    """Returns the new request_id, or None if this idempotency_key was already used."""
    result = await conn.execute(
        text(INSERT_REQUEST),
        {"lat": lat, "lon": lon, "case_type": case_type, "hospital_id": hospital_id,
         "contact": contact, "state": state, "key": key, "token_hash": token_hash},
    )
    return result.scalar_one_or_none()


async def find_request_by_key(conn: AsyncConnection, key: str) -> dict | None:
    result = await conn.execute(text(FIND_BY_KEY), {"key": key})
    row = result.mappings().first()
    return dict(row) if row else None


async def insert_event(conn: AsyncConnection, request_id: int, event_type: str) -> None:
    await conn.execute(text(INSERT_EVENT), {"request_id": request_id, "event_type": event_type})


async def find_request_by_token(conn: AsyncConnection, token_hash: str) -> dict | None:
    result = await conn.execute(text(FIND_BY_TOKEN), {"token_hash": token_hash})
    row = result.mappings().first()
    return dict(row) if row else None


async def list_events(conn: AsyncConnection, request_id: int) -> list[dict]:
    result = await conn.execute(text(LIST_EVENTS), {"request_id": request_id})
    return [dict(row) for row in result.mappings().all()]
