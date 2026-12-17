from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

BloodGroup = Literal["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]


class VerifyRequest(BaseModel):
    decision: Literal["approved", "rejected"]


class VerifyResult(BaseModel):
    request_id: int
    state: str


class BloodRequestCreate(BaseModel):
    blood_group: BloodGroup = Field(examples=["B+"])
    units_needed: int = Field(default=1, ge=1, le=10)


class CandidateView(BaseModel):
    """What hospital staff see about one donor. No name, no exact location."""

    match_id: int
    rank: str
    state: str
    donor_id: int
    approx_distance_km: int
    score: float | None = None
    expires_at: datetime | None = None
    donor_phone: str | None = None  # only filled in AFTER the donor accepts


class BloodRequestResult(BaseModel):
    blood_request_id: int
    emergency_state: str
    blood_request_state: str
    blood_group: str
    units_needed: int
    message: str
    candidates: list[CandidateView]


class DonorResponse(BaseModel):
    token: str
    response: Literal["accept", "decline"]


class DonorResponseResult(BaseModel):
    match_id: int
    state: str
    message: str
    hospital_name: str | None = None
    hospital_phone: str | None = None  # shown to the donor only after accepting
