"""Database queries for emergency requests and hospital matching."""

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection


async def list_case_types(conn: AsyncConnection) -> list[dict]:
    result = await conn.execute(
        text(
            """
            SELECT case_type, description
            FROM case_requirements
            ORDER BY case_type
            """
        )
    )
    return [dict(row) for row in result.mappings()]


async def case_type_exists(conn: AsyncConnection, case_type: str) -> bool:
    result = await conn.execute(
        text(
            """
            SELECT EXISTS (
                SELECT 1
                FROM case_requirements
                WHERE case_type = :case_type
            )
            """
        ),
        {"case_type": case_type},
    )
    return result.scalar_one()


async def find_capable_hospitals(
    conn: AsyncConnection,
    latitude: float,
    longitude: float,
    case_type: str,
    radius_m: int,
    limit: int,
) -> list[dict]:
    result = await conn.execute(
        text(
            """
            WITH request_location AS (
                SELECT ST_SetSRID(
                    ST_MakePoint(:longitude, :latitude), 4326
                )::geography AS location
            )
            SELECT h.hospital_id,
                   h.name,
                   ROUND(
                       (ST_Distance(h.location, p.location) / 1000)::numeric,
                       2
                   )::double precision AS distance_km,
                   c.trauma_level,
                   c.has_icu,
                   c.specialities
            FROM hospitals AS h
            JOIN hospital_capabilities AS c
              ON c.hospital_id = h.hospital_id
            JOIN case_requirements AS r
              ON r.case_type = :case_type
            CROSS JOIN request_location AS p
            WHERE h.is_24x7
              AND ST_DWithin(h.location, p.location, :radius_m)
              AND (
                  r.required_capabilities ->> 'max_trauma_level' IS NULL
                  OR c.trauma_level <=
                     (r.required_capabilities ->> 'max_trauma_level')::integer
              )
              AND (
                  COALESCE(
                      (r.required_capabilities ->> 'needs_icu')::boolean,
                      false
                  ) = false
                  OR c.has_icu
              )
              AND (
                  r.required_capabilities ->> 'speciality' IS NULL
                  OR r.required_capabilities ->> 'speciality'
                     = ANY(c.specialities)
              )
            ORDER BY h.location <-> p.location
            LIMIT :limit
            """
        ),
        {
            "latitude": latitude,
            "longitude": longitude,
            "case_type": case_type,
            "radius_m": radius_m,
            "limit": limit,
        },
    )
    return [dict(row) for row in result.mappings()]


async def insert_request(
    conn: AsyncConnection,
    *,
    lat: float,
    lon: float,
    case_type: str,
    hospital_id: int | None,
    contact: str | None,
    state: str,
    key: str,
    token_hash: str,
) -> int | None:
    result = await conn.execute(
        text(
            """
            INSERT INTO emergency_requests (
                case_type,
                matched_hospital_id,
                bystander_contact,
                location,
                state,
                idempotency_key,
                tracking_token
            )
            VALUES (
                :case_type,
                :hospital_id,
                :contact,
                ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography,
                :state,
                :key,
                :token_hash
            )
            ON CONFLICT (idempotency_key) DO NOTHING
            RETURNING request_id
            """
        ),
        {
            "lat": lat,
            "lon": lon,
            "case_type": case_type,
            "hospital_id": hospital_id,
            "contact": contact,
            "state": state,
            "key": key,
            "token_hash": token_hash,
        },
    )
    return result.scalar_one_or_none()


async def insert_event(
    conn: AsyncConnection, request_id: int, event_type: str
) -> None:
    await conn.execute(
        text(
            """
            INSERT INTO request_events (emergency_request_id, event_type)
            VALUES (:request_id, :event_type)
            """
        ),
        {"request_id": request_id, "event_type": event_type},
    )


async def find_request_by_key(conn: AsyncConnection, key: str) -> dict:
    result = await conn.execute(
        text(
            """
            SELECT request_id, state
            FROM emergency_requests
            WHERE idempotency_key = :key
            """
        ),
        {"key": key},
    )
    row = result.mappings().one()
    return dict(row)


async def find_request_by_token(conn: AsyncConnection, token_hash: str) -> dict | None:
    result = await conn.execute(
        text(
            """
            SELECT e.request_id,
                   e.state,
                   e.case_type,
                   h.name AS matched_hospital
            FROM emergency_requests AS e
            LEFT JOIN hospitals AS h
              ON h.hospital_id = e.matched_hospital_id
            WHERE e.tracking_token = :token_hash
            """
        ),
        {"token_hash": token_hash},
    )
    row = result.mappings().one_or_none()
    return dict(row) if row is not None else None


async def list_events(conn: AsyncConnection, request_id: int) -> list[dict]:
    result = await conn.execute(
        text(
            """
            SELECT event_type, event_at
            FROM request_events
            WHERE emergency_request_id = :request_id
            ORDER BY event_id
            """
        ),
        {"request_id": request_id},
    )
    return [dict(row) for row in result.mappings()]
