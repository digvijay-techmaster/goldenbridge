import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, createEmergency, getCaseTypes } from '../api/client'
import type { CaseType, EmergencyCreated } from '../api/types'
import { LoadingState, RetryState } from '../components/Feedback'
import HospitalMap from '../components/HospitalMap'
import { isValidPhone, isValidLatitude, isValidLongitude } from '../utils/validation'

const LABELS: Record<string, string> = {
  road_accident_major: 'Major road accident',
  head_injury: 'Head injury',
  fracture: 'Broken bone',
  burns: 'Burns',
  cardiac: 'Heart problem',
}

// One key per report. If the person taps twice or the network fails, the backend gives back the same case.
function newKey(): string {
  return globalThis.crypto?.randomUUID?.() ?? `key-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export default function ReportEmergency() {
  const [caseTypes, setCaseTypes] = useState<CaseType[]>([])
  const [loadingCaseTypes, setLoadingCaseTypes] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [selected, setSelected] = useState('')
  const [lat, setLat] = useState('12.9756')
  const [lon, setLon] = useState('77.6070')
  const [contact, setContact] = useState('')
  const [locMsg, setLocMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<EmergencyCreated | null>(null)
  const keyRef = useRef<string>(newKey())

  function loadCaseTypes() {
    setLoadingCaseTypes(true)
    setLoadError('')
    getCaseTypes()
      .then(setCaseTypes)
      .catch(() => setLoadError('Could not load emergency types right now. Check your connection and try again.'))
      .finally(() => setLoadingCaseTypes(false))
  }

  useEffect(() => {
    getCaseTypes()
      .then(setCaseTypes)
      .catch(() => setLoadError('Could not load emergency types right now. Check your connection and try again.'))
      .finally(() => setLoadingCaseTypes(false))
  }, [])

  function fillMyLocation() {
    if (!navigator.geolocation) {
      setLocMsg('This browser cannot share your location. Type it below.')
      return
    }
    setLocMsg('Finding your location...')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(5))
        setLon(pos.coords.longitude.toFixed(5))
        setLocMsg('Location found.')
      },
      () => setLocMsg('Could not get your location. Type it below.'),
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  async function submit() {
    setError('')
    const latitude = Number(lat)
    const longitude = Number(lon)
    if (!selected) {
      setError('Please choose what happened.')
      return
    }
    if (!isValidLatitude(latitude) || !isValidLongitude(longitude)) {
      setError('Latitude must be between -90 and 90, and longitude between -180 and 180.')
      return
    }
    if (contact.trim() && !isValidPhone(contact)) {
      setError('Enter a valid optional contact number with 7–15 digits.')
      return
    }
    setBusy(true)
    try {
      const answer = await createEmergency({
        latitude,
        longitude,
        case_type: selected,
        idempotency_key: keyRef.current,
        ...(contact.trim() ? { bystander_contact: contact.trim() } : {}),
      })
      setResult(answer)
    } catch (e) {
      if (e instanceof ApiError && e.status === 422) setError('Please check the location numbers.')
      else if (e instanceof ApiError && e.status === 400) setError('That case type is not known.')
      else setError('Could not reach the server. Check that the backend is running, then try again.')
    } finally {
      setBusy(false)
    }
  }

  function reset() {
    setResult(null)
    setSelected('')
    setError('')
    keyRef.current = newKey()
  }

  // ---------- result screen ----------
  if (result) {
    const h = result.matched_hospital
    const canDrawMap = h !== null && typeof h.latitude === 'number' && typeof h.longitude === 'number'
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">Suggested hospital</h1>

        {h ? (
          <section className="space-y-3 rounded-2xl bg-white p-5 shadow">
            <p className="text-xl font-bold">{h.name}</p>
            <p className="text-slate-700">About {h.distance_km} km away (straight line, not road time)</p>
            <div className="flex flex-wrap gap-2 text-sm">
              {h.trauma_level !== null && (
                <span className="rounded-full bg-slate-100 px-3 py-1">Trauma level {h.trauma_level}</span>
              )}
              {h.has_icu && <span className="rounded-full bg-slate-100 px-3 py-1">ICU</span>}
              {h.specialities.map((s) => (
                <span key={s} className="rounded-full bg-slate-100 px-3 py-1">
                  {s}
                </span>
              ))}
            </div>
            <p>{result.message}</p>
          </section>
        ) : (
          <section className="space-y-3 rounded-2xl border-2 border-red-600 bg-red-50 p-5">
            <p className="font-bold text-red-700">{result.message}</p>
            <a href="tel:112" className="block rounded-xl bg-red-600 py-4 text-center text-lg font-bold text-white">
              Call 112 now
            </a>
          </section>
        )}

        {h && canDrawMap && (
          <HospitalMap
            personLat={Number(lat)}
            personLon={Number(lon)}
            hospital={h}
            alternates={result.alternates}
          />
        )}
        {h && !canDrawMap && (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
            The map needs hospital coordinates. Update the backend (latitude and longitude in the answer).
          </p>
        )}

        {result.alternates.length > 0 && (
          <section className="rounded-2xl bg-white p-5 shadow">
            <p className="mb-2 font-semibold">Other options</p>
            <ul className="space-y-1 text-slate-700">
              {result.alternates.map((a) => (
                <li key={a.hospital_id}>
                  {a.name}, about {a.distance_km} km
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{result.safety_notice}</p>

        <div className="flex flex-col gap-3">
          <Link
            to={`/track/${result.tracking_token}`}
            className="rounded-xl bg-slate-900 py-4 text-center font-bold text-white"
          >
            Track this case
          </Link>
          <button onClick={reset} className="rounded-xl border border-slate-300 bg-white py-4 font-semibold">
            Report another case
          </button>
        </div>

        <details className="rounded-xl bg-white p-3 text-sm shadow">
          <summary className="cursor-pointer font-semibold">Show the raw API answer (request {result.request_id})</summary>
          <pre className="mt-2 overflow-x-auto text-xs">{JSON.stringify(result, null, 2)}</pre>
        </details>
      </div>
    )
  }

  // ---------- form screen ----------
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Find the nearest hospital</h1>

      <section>
        <h2 className="mb-2 font-semibold">1. What happened?</h2>
        {loadingCaseTypes && <LoadingState message="Loading emergency types…" />}
        {loadError && <RetryState message={loadError} onRetry={loadCaseTypes} busy={loadingCaseTypes} />}
        {!loadingCaseTypes && !loadError && caseTypes.length === 0 && (
          <div className="empty-state">
            <h4>No emergency types are available</h4>
            <p>Try again in a moment, or call 112 directly if someone is in immediate danger.</p>
            <button type="button" className="feedback-retry" onClick={() => loadCaseTypes()}>
              Reload emergency types
            </button>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          {caseTypes.map((c) => (
            <button
              key={c.case_type}
              onClick={() => setSelected(c.case_type)}
              aria-pressed={selected === c.case_type}
              className={`min-h-14 rounded-xl border-2 px-3 py-3 text-base font-semibold ${
                selected === c.case_type
                  ? 'border-red-600 bg-red-50 text-red-700 ring-2 ring-red-600'
                  : 'border-slate-300 bg-white'
              }`}
            >
              {LABELS[c.case_type] ?? c.case_type}
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold">2. Where are you?</h2>
        <button
          onClick={fillMyLocation}
          className="min-h-14 w-full rounded-xl border-2 border-blue-600 bg-white py-3 font-semibold text-blue-700"
        >
          Use my location
        </button>
        {locMsg && <p className="text-sm text-slate-600">{locMsg}</p>}
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            Latitude
            <input
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              inputMode="decimal"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3 text-base"
            />
          </label>
          <label className="text-sm">
            Longitude
            <input
              value={lon}
              onChange={(e) => setLon(e.target.value)}
              inputMode="decimal"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3 text-base"
            />
          </label>
        </div>
        <p className="text-xs text-slate-500">
          Our sample hospitals are only in Bengaluru, so places outside the city will find no hospital.
        </p>
      </section>

      <section>
        <label className="text-sm font-semibold">
          3. Your phone number (optional)
          <input
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            inputMode="tel"
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3 text-base font-normal"
          />
        </label>
      </section>

      {error && <p className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700" role="alert">{error}</p>}

      <button
        onClick={submit}
        disabled={busy}
        className="min-h-14 w-full rounded-xl bg-red-600 py-4 text-lg font-bold text-white disabled:opacity-60"
      >
        {busy ? 'Finding the nearest hospital...' : 'Find hospital'}
      </button>
    </div>
  )
}
