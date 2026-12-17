export type CaseType = { case_type: string; description: string | null }

export type Hospital = {
  hospital_id: number
  name: string
  latitude?: number
  longitude?: number
  distance_km: number
  trauma_level: number | null
  has_icu: boolean
  specialities: string[]
}

export type EmergencyRequest = {
  latitude: number
  longitude: number
  case_type: string
  idempotency_key: string
  bystander_contact?: string
}

export type EmergencyCreated = {
  request_id: number
  state: string
  case_type: string
  matched_hospital: Hospital | null
  alternates: Hospital[]
  distance_basis: string
  message: string
  safety_notice: string
  tracking_token: string
  tracking_link: string
}

export type TimelineEvent = { event_type: string; event_at: string }

export type EmergencyStatus = {
  request_id: number
  state: string
  case_type: string
  matched_hospital: string | null
  timeline: TimelineEvent[]
}

export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-'

export type VerifyResult = { request_id: number; state: string }

export type DonorCandidate = {
  match_id: number
  rank: string
  state: string
  donor_id: number
  approx_distance_km: number
  score?: number | null
  expires_at?: string | null
  donor_phone?: string | null
}

export type BloodRequest = {
  blood_request_id: number
  emergency_state: string
  blood_request_state: string
  blood_group: BloodGroup
  units_needed: number
  message: string
  candidates: DonorCandidate[]
}

export type DonorResponseResult = {
  match_id: number
  state: string
  message: string
  hospital_name: string | null
  hospital_phone: string | null
}
