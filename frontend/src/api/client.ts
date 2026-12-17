import type { CaseType, EmergencyCreated, EmergencyRequest, EmergencyStatus } from './types'

const BASE = '/api/v1'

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
  const res = await fetch(BASE + path, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  })
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new ApiError(res.status, body)
  }
  return res.json() as Promise<T>
}

export const getCaseTypes = () => request<CaseType[]>('/case-types')

export const createEmergency = (data: EmergencyRequest) =>
  request<EmergencyCreated>('/emergencies', { method: 'POST', body: JSON.stringify(data) })

export const getStatus = (token: string) =>
  request<EmergencyStatus>(`/track/${encodeURIComponent(token)}`)
