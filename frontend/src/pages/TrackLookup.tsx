import { type FormEvent, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

export default function TrackLookup() {
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError('')
    const cleanToken = token.trim()
    if (!cleanToken) return setError('Enter the tracking token from your emergency report.')
    if (busy) return
    setBusy(true)
    navigate(`/track/${encodeURIComponent(cleanToken)}`)
  }

  return (
    <section className="space-y-6 rounded-3xl bg-white p-6 shadow-xl shadow-slate-200/60 sm:p-8">
      <div>
        <p className="eyebrow">Case tracking</p>
        <h1 className="mt-2 text-3xl font-black tracking-tight text-navy">Track your emergency</h1>
        <p className="mt-3 leading-7 text-slate-600">Enter the tracking token you received after submitting your emergency report.</p>
      </div>
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm font-bold text-slate-700">
          Tracking token
          <input value={token} onChange={(event) => { setToken(event.target.value); setError('') }} required placeholder="Paste your tracking token" aria-invalid={Boolean(error)} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-base outline-none transition focus:border-red focus:ring-4 focus:ring-red/10" />
        </label>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-navy px-5 py-4 font-bold text-white transition hover:-translate-y-0.5 hover:bg-navy-light">{busy ? 'Opening case…' : 'View live case status'}</button>
      </form>
      <Link to="/" className="block text-center text-sm font-bold text-red hover:underline">Return to GoldenBridge home</Link>
    </section>
  )
}
