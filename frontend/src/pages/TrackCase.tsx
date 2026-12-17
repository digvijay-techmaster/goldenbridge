import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ApiError, getStatus } from '../api/client'
import type { EmergencyStatus } from '../api/types'
import { LoadingState, RetryState } from '../components/Feedback'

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
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)
  const loadingRef = useRef(false)

  useEffect(() => {
    let alive = true
    const load = () => {
      if (loadingRef.current) return
      loadingRef.current = true
      setLoading(true)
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
                ? 'Tracking link not found. Check the link and try again.'
                : 'We could not load this case right now. Check your connection and try again.',
            )
          }
        })
        .finally(() => {
          loadingRef.current = false
          if (alive) setLoading(false)
        })
    }
    load()
    const id = setInterval(load, 5000) // live push (SSE) comes in a later phase
    return () => {
      alive = false
      loadingRef.current = false
      clearInterval(id)
    }
  }, [token, reloadKey])

  const current = status ? STEPS.findIndex(([key]) => key === status.state) : -1
  const problem = status?.state === 'rejected' || status?.state === 'escalated'

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Case status</h1>
      {loading && !status && <LoadingState message="Loading case status…" />}
      {error && <RetryState message={error} onRetry={() => setReloadKey((key) => key + 1)} busy={loading} />}
      {!loading && !status && !error && (
        <div className="empty-state">
          <h4>No case status is available</h4>
          <p>Try loading the tracking link again, or return to the report page.</p>
          <button type="button" className="feedback-retry" onClick={() => setReloadKey((key) => key + 1)}>
            Reload case status
          </button>
        </div>
      )}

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
