from datetime import datetime

from pydantic import BaseModel, Field


class EmergencyCreate(BaseModel):
    """What the bystander sends us."""

    latitude: float = Field(ge=-90, le=90, examples=[12.9756])
    longitude: float = Field(ge=-180, le=180, examples=[77.6070])
    case_type: str = Field(min_length=1, max_length=50, examples=["road_accident_major"])
    idempotency_key: str = Field(
        min_length=8, max_length=100, examples=["3f6c9b52-0d4e-4c6e-9a53-6d1c2b7a1111"]
    )
    bystander_contact: str | None = Field(default=None, max_length=30)


class HospitalMatch(BaseModel):
    hospital_id: int
    name: str
    latitude: float
    longitude: float
    distance_km: float
    trauma_level: int | None
    has_icu: bool
    specialities: list[str]


class EmergencyCreated(BaseModel):
    """What we send back."""

    request_id: int
    state: str
    case_type: str
    matched_hospital: HospitalMatch | None
    alternates: list[HospitalMatch]
    distance_basis: str
    message: str
    safety_notice: str
    tracking_token: str
    tracking_link: str


class CaseTypeOut(BaseModel):
    case_type: str
    description: str | None


class TimelineEvent(BaseModel):
    event_type: str
    event_at: datetime


class EmergencyStatus(BaseModel):
    request_id: int
    state: str
    case_type: str
    matched_hospital: str | None
    timeline: list[TimelineEvent]
