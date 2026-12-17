"""HTTP only: read the request, call the service, send the answer."""
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncConnection

from app.core.database import get_connection
from app.modules.matching import service
from app.modules.matching.schemas import (
    BloodRequestCreate,
    BloodRequestResult,
    DonorResponse,
    DonorResponseResult,
    VerifyRequest,
    VerifyResult,
)
from app.modules.notifications.sender import NotificationSender, get_sender

router = APIRouter(prefix="/api/v1", tags=["blood matching"])


# NOTE: the two "staff" endpoints below are OPEN for now (anyone can call them).
# Phase 7 adds login and roles. Do not put this on the internet before that.

@router.post("/emergencies/{request_id}/verify", response_model=VerifyResult)
async def verify(
    request_id: int, data: VerifyRequest, conn: AsyncConnection = Depends(get_connection)
):
    """Staff step: approve or reject a matched emergency."""
    return await service.verify_emergency(conn, request_id, data.decision)


@router.post(
    "/emergencies/{request_id}/blood-request", response_model=BloodRequestResult, status_code=201
)
async def create_blood_request(
    request_id: int,
    data: BloodRequestCreate,
    conn: AsyncConnection = Depends(get_connection),
    sender: NotificationSender = Depends(get_sender),
):
    """Staff step: the hospital needs blood. We rank donors and ask the best one."""
    return await service.create_blood_request(conn, sender, request_id, data)


@router.get("/emergencies/{request_id}/blood-request", response_model=BloodRequestResult)
async def read_blood_request(request_id: int, conn: AsyncConnection = Depends(get_connection)):
    """Staff view: who was asked, and what they answered."""
    return await service.get_blood_request(conn, request_id)


@router.post("/matches/{match_id}/respond", response_model=DonorResponseResult)
async def respond(
    match_id: int,
    data: DonorResponse,
    conn: AsyncConnection = Depends(get_connection),
    sender: NotificationSender = Depends(get_sender),
):
    """Donor step: accept or decline. The secret token comes from the SMS."""
    return await service.respond(conn, sender, match_id, data)
