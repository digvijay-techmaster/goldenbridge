import type { BloodGroup, BloodRequest, CaseType, DonorResponseResult, EmergencyCreated, EmergencyRequest, EmergencyStatus, VerifyResult } from './types'

const BASE = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '')

export class ApiError extends Error {
  status: number
  body: unknown
  constructor(status: number, body: unknown) {
    super(`API error ${status}`)
    this.status = status
    this.body = body
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  if (init?.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')

  let res: Response
  try {
    res = await fetch(BASE + path, { ...init, headers })
  } catch {
    throw new ApiError(0, { message: 'Network request failed' })
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '')
    let body: unknown = null
    if (text) {
      try {
        body = JSON.parse(text)
      } catch {
        body = { message: text.slice(0, 500) }
      }
    }
    throw new ApiError(res.status, body)
  }

  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

export const getCaseTypes = () => request<CaseType[]>('/case-types')

export const createEmergency = (data: EmergencyRequest) =>
  request<EmergencyCreated>('/emergencies', { method: 'POST', body: JSON.stringify(data) })

export const getStatus = (token: string) =>
  request<EmergencyStatus>(`/track/${encodeURIComponent(token)}`)

export const verifyEmergency = (requestId: number, decision: 'approved' | 'rejected') =>
  request<VerifyResult>(`/emergencies/${requestId}/verify`, {
    method: 'POST',
    body: JSON.stringify({ decision }),
  })

export const createBloodRequest = (requestId: number, bloodGroup: BloodGroup, unitsNeeded: number) =>
  request<BloodRequest>(`/emergencies/${requestId}/blood-request`, {
    method: 'POST',
    body: JSON.stringify({ blood_group: bloodGroup, units_needed: unitsNeeded }),
  })

export const getBloodRequest = (requestId: number) =>
  request<BloodRequest>(`/emergencies/${requestId}/blood-request`)

export const respondToMatch = (matchId: number, token: string, response: 'accept' | 'decline') =>
  request<DonorResponseResult>(`/matches/${matchId}/respond`, {
    method: 'POST',
    body: JSON.stringify({ token, response }),
  })
