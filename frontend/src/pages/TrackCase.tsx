import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ApiError, getStatus } from '../api/client'
import type { EmergencyStatus } from '../api/types'

const STEPS: [string, string][] = [
  ['submitted', 'Submitted'],
  ['matched', 'Hospital matched'],
  ['verified', 'Verified'],
  ['blood_needed', 'Blood needed'],
  ['donor_notified', 'Donor notified'],
  ['donor_confirmed', 'Donor confirmed'],
  ['closed', 'Closed'],
]

const EVENT_LABELS: Record<string, string> = {
  submitted: 'Case submitted',
  hospital_matched: 'Hospital matched',
  verified: 'Case verified',
  rejected: 'Case rejected',
  blood_flagged: 'Blood need flagged',
  donors_ranked: 'Donors ranked',
  donor_notified: 'A donor was asked',
  donor_declined: 'A donor declined',
  standby_activated: 'Next donor asked',
  donor_accepted: 'A donor accepted',
  standbys_released: 'Other donors released',
  donors_exhausted: 'No donor left to ask',
}

export default function TrackCase() {
  const { token = '' } = useParams()
  const [status, setStatus] = useState<EmergencyStatus | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    const load = () =>
      getStatus(token)
        .then((s) => {
          if (alive) {
            setStatus(s)
            setError('')
          }
        })
        .catch((e) => {
          if (alive) {
            setError(
              e instanceof ApiError && e.status === 404
                ? 'Tracking link not found.'
                : 'Could not reach the server. Trying again...',
            )
          }
        })
    load()
    const id = setInterval(load, 5000) // live push (SSE) comes in a later phase
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [token])

  const current = status ? STEPS.findIndex(([key]) => key === status.state) : -1
  const problem = status?.state === 'rejected' || status?.state === 'escalated'

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Case status</h1>
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}

      {status && (
        <>
          <section className="space-y-1 rounded-2xl bg-white p-5 shadow">
            <p className="text-sm text-slate-500">Case number {status.request_id}</p>
            <p className="text-lg font-bold">{status.matched_hospital ?? 'No hospital matched yet'}</p>
          </section>

          {problem && (
            <p className="rounded-xl border-2 border-red-600 bg-red-50 p-3 font-semibold text-red-700">
              This case needs attention. Please call 112.
            </p>
          )}

          <ol className="space-y-2 rounded-2xl bg-white p-5 shadow">
            {STEPS.map(([key, label], i) => (
              <li key={key} className={i <= current ? 'font-semibold text-green-700' : 'text-slate-400'}>
                {i < current ? '✔' : i === current ? '●' : '○'} {label}
              </li>
            ))}
          </ol>

          <section className="rounded-2xl bg-white p-5 shadow">
            <p className="mb-2 font-semibold">Timeline</p>
            <ul className="space-y-1 text-sm text-slate-700">
              {status.timeline.map((ev, i) => (
                <li key={i}>
                  {new Date(ev.event_at).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })}
                  {'  '}
                  {EVENT_LABELS[ev.event_type] ?? ev.event_type}
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      <Link to="/" className="block text-center font-semibold text-blue-700 underline">
        Back to report screen
      </Link>
    </div>
  )
}
