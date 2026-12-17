"""HTTP only: read the request, call the service, send the answer."""
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.ext.asyncio import AsyncConnection

from app.core.database import get_connection
from app.modules.emergencies import service
from app.modules.emergencies.schemas import (
    CaseTypeOut,
    EmergencyCreate,
    EmergencyCreated,
    EmergencyStatus,
)

router = APIRouter(prefix="/api/v1", tags=["emergencies"])


@router.get("/case-types", response_model=list[CaseTypeOut])
async def case_types(conn: AsyncConnection = Depends(get_connection)):
    """The list of case types, for the buttons on the emergency screen."""
    return await service.list_case_types(conn)


@router.post("/emergencies", response_model=EmergencyCreated, status_code=201)
async def create_emergency(
    data: EmergencyCreate, response: Response, conn: AsyncConnection = Depends(get_connection)
):
    """Send a location and a case type. Get back the closest hospital that can treat it."""
    try:
        answer, created = await service.create_emergency(conn, data)
    except service.UnknownCaseType as error:
        raise HTTPException(
            status_code=400,
            detail={"error": "unknown_case_type", "valid_case_types": error.args[0]},
        )
    if not created:
        response.status_code = 200  # same idempotency_key again: nothing new was created
    return answer


@router.get("/track/{token}", response_model=EmergencyStatus)
async def track(token: str, conn: AsyncConnection = Depends(get_connection)):
    """Family and bystander follow one case with the tracking token."""
    status = await service.get_status(conn, token)
    if status is None:
        raise HTTPException(status_code=404, detail="Tracking link not found")
    return status
