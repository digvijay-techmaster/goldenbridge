import { type FormEvent, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, getBloodRequest } from '../api/client'
import type { BloodGroup, BloodRequest } from '../api/types'
import { isPositiveInteger } from '../utils/validation'

const GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']

function Icon({ name }: { name: 'grid' | 'droplet' | 'inbox' | 'users' | 'history' | 'settings' | 'bell' | 'menu' | 'hospital' | 'clock' | 'arrow' | 'lock' | 'check' }) {
  const paths = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
    droplet: <path d="M12 3S6 9.2 6 13.5a6 6 0 0 0 12 0C18 9.2 12 3 12 3Z" />,
    inbox: <><path d="M4 4h16v13H4z" /><path d="M4 13h4l2 3h4l2-3h4" /></>,
    users: <><circle cx="9" cy="8" r="3" /><path d="M3 20c.5-3.5 2.5-5 6-5s5.5 1.5 6 5" /><path d="M16 5.5a3 3 0 0 1 0 5.5M17 15c2.5.2 3.8 1.7 4 4" /></>,
    history: <><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5M12 7v5l3 2" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.8 1.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.1h-2.5V20a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1-1.8-1.8.1-.1A1.7 1.7 0 0 0 8 15a1.7 1.7 0 0 0-1.6-1H6v-2.5h.4A1.7 1.7 0 0 0 8 10a1.7 1.7 0 0 0-.3-1.9l-.1-.1 1.8-1.8.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.6v-.1h2.5V5a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1 1.8 1.8-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.1v2.5h-.1a1.7 1.7 0 0 0-1.6 1.5Z" /></>,
    bell: <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 22h4" /></>,
    menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
    hospital: <><path d="M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16" /><path d="M9 21v-5h6v5M12 6v6M9 9h6" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
    check: <path d="m5 12 4 4L19 6" />,
  }
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}

export default function BloodBankDashboard() {
  const [mobileNav, setMobileNav] = useState(false)
  const [requestId, setRequestId] = useState('')
  const [request, setRequest] = useState<BloodRequest | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function loadRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const id = Number(requestId)
    if (!isPositiveInteger(id)) return setError('Enter a valid positive emergency request ID.')
    setBusy(true); setError('')
    try { setRequest(await getBloodRequest(id)) }
    catch (caught) { setRequest(null); setError(errorMessage(caught)) }
    finally { setBusy(false) }
  }

  return <div className="dashboard-shell blood-bank-shell">
    <aside className={`dashboard-sidebar ${mobileNav ? 'dashboard-sidebar-open' : ''}`}><div className="dashboard-brand"><span className="brand-mark"><Icon name="droplet" /></span><span>Golden<span>Bridge</span></span></div><div className="dashboard-role"><span className="role-avatar blood-role-avatar">BB</span><div><strong>Blood bank staff</strong><small>Operations portal</small></div></div><nav className="dashboard-nav" aria-label="Blood bank dashboard"><a className="dashboard-nav-active" href="#overview"><Icon name="grid" />Overview</a><a href="#inventory"><Icon name="droplet" />Blood inventory</a><a href="#requests"><Icon name="inbox" />Emergency requests</a><a href="#donors"><Icon name="users" />Donor coordination</a><a href="#history"><Icon name="history" />Request history</a><Link to="/blood-bank/profile"><Icon name="settings" />Profile</Link></nav><div className="dashboard-sidebar-footer"><div className="secure-note"><Icon name="lock" /><span><strong>Secure workspace</strong><small>Role-based access ready</small></span></div><Link to="/" className="dashboard-exit">← Return to public site</Link></div></aside>
    <div className="dashboard-content"><header className="dashboard-topbar"><button className="dashboard-menu" onClick={() => setMobileNav(!mobileNav)} aria-label="Toggle navigation"><Icon name="menu" /></button><div><p className="dashboard-kicker">Blood bank operations</p><h1>Good morning, staff team</h1></div><div className="dashboard-top-actions"><button className="dashboard-icon-button" aria-label="Notifications"><Icon name="bell" /></button><div className="dashboard-user"><span className="role-avatar blood-role-avatar">BB</span><span>Blood bank staff</span></div></div></header>
      <main className="dashboard-main" id="overview"><div className="dashboard-page-heading"><div><p className="dashboard-kicker">Live workspace</p><h2>Blood bank overview</h2><p>Keep emergency blood coordination clear, private and accountable.</p></div><span className="api-badge"><span />Connected to supported APIs</span></div>
        <section className="dashboard-stats"><Stat label="Total blood units" value="—" detail="Inventory API unavailable" icon="droplet" /><Stat label="Requests received" value="—" detail="Request list API unavailable" icon="inbox" /><Stat label="Pending requests" value="—" detail="Request list API unavailable" icon="clock" /><Stat label="Fulfilled requests" value="—" detail="History API unavailable" icon="check" /></section>
        <section id="inventory" className="dashboard-panel"><div className="panel-heading"><div><h3>Blood inventory</h3><p>All supported blood groups are ready for inventory data when the backend exposes a stock endpoint.</p></div><span className="panel-status">Awaiting inventory API</span></div><div className="blood-inventory-grid">{GROUPS.map((group) => <article className="blood-inventory-card" key={group}><span className="blood-group-badge">{group}</span><div><strong>—</strong><small>Units unavailable</small></div><span className="stock-warning">Stock unknown</span></article>)}</div><div className="unsupported-note"><Icon name="lock" /><span>Adding or updating stock is disabled because no inventory mutation endpoint exists in the current backend.</span></div></section>
        <section id="requests" className="dashboard-panel"><div className="panel-heading"><div><h3>Emergency blood requests</h3><p>Look up one real request by emergency ID. Hospital, patient, location and request history list endpoints are not currently available.</p></div><span className="panel-status panel-status-red">Lookup connected</span></div><form className="blood-request-lookup" onSubmit={loadRequest}><label>Emergency request ID<input value={requestId} onChange={(event) => setRequestId(event.target.value)} inputMode="numeric" placeholder="e.g. 42" /></label><button className="button button-primary" disabled={busy} type="submit">{busy ? 'Loading…' : 'Load request'}<Icon name="arrow" /></button></form>{error && <p className="dashboard-notice error">{error}</p>}{request ? <RequestSummary request={request} /> : <div className="empty-state"><span className="empty-icon"><Icon name="inbox" /></span><h4>No request loaded</h4><p>Enter an emergency request ID to view its blood group, units, request status and donor coordination response.</p></div>}</section>
        <section id="donors" className="dashboard-panel"><div className="panel-heading"><div><h3>Donor coordination</h3><p>Candidate information is shown only when returned by the blood-request API. Personal details remain hidden unless the backend explicitly provides them.</p></div><span className="panel-status panel-status-red">API-supported</span></div>{request ? <DonorTable request={request} /> : <div className="compact-empty"><Icon name="users" /><p>Load a blood request above to view matching donor status.</p></div>}</section>
        <section id="history" className="dashboard-panel"><div className="panel-heading"><div><h3>Request history</h3><p>Completed, pending and rejected request history will appear when a blood-bank-scoped list endpoint is added.</p></div><span className="panel-status">Awaiting history API</span></div><div className="empty-state"><span className="empty-icon"><Icon name="history" /></span><h4>No request history available</h4><p>This frontend does not create local records or display fabricated history.</p></div></section>
      </main></div>
  </div>
}

function Stat({ label, value, detail, icon }: { label: string; value: string; detail: string; icon: 'droplet' | 'inbox' | 'clock' | 'check' }) { return <article className="dashboard-stat"><span className="dashboard-stat-icon"><Icon name={icon} /></span><div><p>{label}</p><strong>{value}</strong><small>{detail}</small></div></article> }
function RequestSummary({ request }: { request: BloodRequest }) { return <div className="request-summary-card"><div className="request-summary-group"><span className="blood-group-badge">{request.blood_group}</span><div><strong>{request.units_needed} units required</strong><small>Blood request #{request.blood_request_id}</small></div></div><span className="request-state">{request.blood_request_state}</span><p>{request.message}</p><div className="request-meta"><span>Emergency state: <strong>{request.emergency_state}</strong></span><span>Hospital name and location: <strong>Not included in current API response</strong></span></div></div> }
function DonorTable({ request }: { request: BloodRequest }) { return <div className="donor-table-wrap"><table className="donor-table"><thead><tr><th>Donor reference</th><th>Rank</th><th>Distance</th><th>Coordination status</th></tr></thead><tbody>{request.candidates.length ? request.candidates.map((candidate) => <tr key={candidate.match_id}><td><span className="candidate-avatar">D</span>Donor #{candidate.donor_id}</td><td>{candidate.rank}</td><td>{candidate.approx_distance_km} km</td><td><span className="candidate-state">{candidate.state}</span></td></tr>) : <tr><td colSpan={4}>No donor candidates returned for this request.</td></tr>}</tbody></table></div> }
function errorMessage(error: unknown) { if (error instanceof ApiError) { if (error.status === 404) return 'No blood request was found for that emergency ID.'; if (error.status === 409) return 'The request changed while loading. Try again.' } return 'Could not reach the backend. Try again.' }
