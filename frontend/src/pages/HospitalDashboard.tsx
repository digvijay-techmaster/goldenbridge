import { type FormEvent, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, createBloodRequest, getBloodRequest, verifyEmergency } from '../api/client'
import type { BloodGroup, BloodRequest } from '../api/types'
import { isPositiveInteger } from '../utils/validation'

const BLOOD_GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']

function Icon({ name }: { name: 'grid' | 'inbox' | 'droplet' | 'users' | 'settings' | 'bell' | 'menu' | 'arrow' | 'check' | 'x' | 'lock' | 'hospital' | 'clock' }) {
  const paths = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
    inbox: <><path d="M4 4h16v13H4z" /><path d="M4 13h4l2 3h4l2-3h4" /></>,
    droplet: <path d="M12 3S6 9.2 6 13.5a6 6 0 0 0 12 0C18 9.2 12 3 12 3Z" />,
    users: <><circle cx="9" cy="8" r="3" /><path d="M3 20c.5-3.5 2.5-5 6-5s5.5 1.5 6 5" /><path d="M16 5.5a3 3 0 0 1 0 5.5M17 15c2.5.2 3.8 1.7 4 4" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.8 1.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.1h-2.5V20a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1-1.8-1.8.1-.1A1.7 1.7 0 0 0 8 15a1.7 1.7 0 0 0-1.6-1H6v-2.5h.4A1.7 1.7 0 0 0 8 10a1.7 1.7 0 0 0-.3-1.9l-.1-.1 1.8-1.8.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.6v-.1h2.5V5a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1 1.8 1.8-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.1v2.5h-.1a1.7 1.7 0 0 0-1.6 1.5Z" /></>,
    bell: <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 22h4" /></>,
    menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
    arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
    check: <path d="m5 12 4 4L19 6" />, x: <><path d="m6 6 12 12M18 6 6 18" /></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
    hospital: <><path d="M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16" /><path d="M9 21v-5h6v5M12 6v6M9 9h6" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  }
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}

export default function HospitalDashboard() {
  const [mobileNav, setMobileNav] = useState(false)
  const [requestId, setRequestId] = useState('')
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>('O+')
  const [units, setUnits] = useState(1)
  const [bloodRequest, setBloodRequest] = useState<BloodRequest | null>(null)
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  function parseId() {
    const id = Number(requestId)
    return Number.isInteger(id) && id > 0 ? id : null
  }

  async function handleVerify(decision: 'approved' | 'rejected') {
    const id = parseId()
    if (!id) return setNotice({ type: 'error', text: 'Enter a valid positive emergency request ID first.' })
    setBusy(true); setNotice(null)
    try {
      const result = await verifyEmergency(id, decision)
      setNotice({ type: 'success', text: `Case ${result.request_id} ${result.state}.` })
    } catch (error) { setNotice({ type: 'error', text: getErrorMessage(error) }) } finally { setBusy(false) }
  }

  async function handleBloodRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const id = parseId()
    if (!id) return setNotice({ type: 'error', text: 'Enter a valid positive emergency request ID first.' })
    if (!isPositiveInteger(units, 10)) return setNotice({ type: 'error', text: 'Units required must be a whole number between 1 and 10.' })
    setBusy(true); setNotice(null)
    try { setBloodRequest(await createBloodRequest(id, bloodGroup, units)); setNotice({ type: 'success', text: 'Blood request created and donor matching started.' }) }
    catch (error) { setNotice({ type: 'error', text: getErrorMessage(error) }) } finally { setBusy(false) }
  }

  async function loadBloodRequest() {
    const id = parseId()
    if (!id) return setNotice({ type: 'error', text: 'Enter a valid emergency request ID first.' })
    setBusy(true); setNotice(null)
    try { setBloodRequest(await getBloodRequest(id)) } catch (error) { setNotice({ type: 'error', text: getErrorMessage(error) }) } finally { setBusy(false) }
  }

  return <div className="dashboard-shell">
    <aside className={`dashboard-sidebar ${mobileNav ? 'dashboard-sidebar-open' : ''}`}><div className="dashboard-brand"><span className="brand-mark"><Icon name="hospital" /></span><span>Golden<span>Bridge</span></span></div><div className="dashboard-role"><span className="role-avatar">HS</span><div><strong>Hospital staff</strong><small>Operations portal</small></div></div><nav className="dashboard-nav" aria-label="Hospital dashboard"><a className="dashboard-nav-active" href="#overview"><Icon name="grid" />Overview</a><a href="#cases"><Icon name="inbox" />Emergency cases</a><a href="#blood"><Icon name="droplet" />Blood requests</a><a href="#patients"><Icon name="users" />Patients</a><a href="#settings"><Icon name="settings" />Settings</a></nav><div className="dashboard-sidebar-footer"><div className="secure-note"><Icon name="lock" /><span><strong>Secure workspace</strong><small>Role-based access ready</small></span></div><Link to="/" className="dashboard-exit">← Return to public site</Link></div></aside>
    <div className="dashboard-content"><header className="dashboard-topbar"><button className="dashboard-menu" onClick={() => setMobileNav(!mobileNav)} aria-label="Toggle navigation"><Icon name="menu" /></button><div><p className="dashboard-kicker">Hospital operations</p><h1>Good morning, staff team</h1></div><div className="dashboard-top-actions"><button className="dashboard-icon-button" aria-label="Notifications"><Icon name="bell" /></button><div className="dashboard-user"><span className="role-avatar">HS</span><span>Hospital staff</span></div></div></header>
      <main className="dashboard-main" id="overview"><div className="dashboard-page-heading"><div><p className="dashboard-kicker">Live workspace</p><h2>Dashboard overview</h2><p>Coordinate emergency response and blood support from one place.</p></div><span className="api-badge"><span />Connected to supported APIs</span></div>
        <section className="dashboard-stats"><Stat label="Total emergency cases" value="—" detail="Not provided by backend" icon="inbox" /><Stat label="Pending cases" value="—" detail="Case list API unavailable" icon="clock" /><Stat label="Active cases" value="—" detail="Case list API unavailable" icon="hospital" /><Stat label="Completed cases" value="—" detail="Case list API unavailable" icon="check" /></section>
        <section id="cases" className="dashboard-panel"><div className="panel-heading"><div><h3>Emergency case management</h3><p>Staff verification is connected. Incoming case list will appear when the backend provides a hospital-scoped list endpoint.</p></div><span className="panel-status">Awaiting case list API</span></div><div className="empty-state"><span className="empty-icon"><Icon name="inbox" /></span><h4>No incoming cases to display</h4><p>There is currently no backend endpoint for hospital-scoped emergency reports, patient details, or case statistics.</p></div><div className="case-actions"><label>Emergency request ID<input value={requestId} onChange={(event) => setRequestId(event.target.value)} inputMode="numeric" placeholder="e.g. 42" /></label><div className="case-action-buttons"><button className="button button-approve" disabled={busy} onClick={() => handleVerify('approved')}><Icon name="check" />Verify case</button><button className="button button-reject" disabled={busy} onClick={() => handleVerify('rejected')}><Icon name="x" />Reject case</button></div></div></section>
        <section id="blood" className="dashboard-grid"><div className="dashboard-panel"><div className="panel-heading"><div><h3>Create blood request</h3><p>Starts the existing donor matching workflow for an emergency request.</p></div><span className="panel-status panel-status-red">Connected</span></div><form className="blood-form" onSubmit={handleBloodRequest}><label>Blood group<select value={bloodGroup} onChange={(event) => setBloodGroup(event.target.value as BloodGroup)}>{BLOOD_GROUPS.map((group) => <option key={group}>{group}</option>)}</select></label><label>Units required<input type="number" min="1" max="10" value={units} onChange={(event) => setUnits(Number(event.target.value))} /></label><button className="button button-primary" disabled={busy} type="submit"><Icon name="droplet" />Create request</button></form>{notice && <p className={`dashboard-notice ${notice.type}`}>{notice.text}</p>}</div><div className="dashboard-panel"><div className="panel-heading"><div><h3>Existing blood request</h3><p>View status and donor coordination for one emergency.</p></div><span className="panel-status panel-status-red">Connected</span></div>{bloodRequest ? <BloodRequestView request={bloodRequest} /> : <div className="compact-empty"><Icon name="droplet" /><p>Enter an emergency request ID above, then load its blood request.</p></div>}<button className="button button-secondary" disabled={busy} onClick={loadBloodRequest}>Load request status <Icon name="arrow" /></button></div></section>
        <section id="patients" className="dashboard-panel"><div className="panel-heading"><div><h3>Patients and donor coordination</h3><p>Privacy-safe details will be shown here when hospital-scoped backend endpoints are available.</p></div></div><div className="feature-placeholder"><div><span className="empty-icon"><Icon name="users" /></span><h4>Patient records are not connected yet</h4><p>The current API exposes donor candidate status only after a blood request is created. It does not expose patient profiles, case lists, or treatment records.</p></div><div className="placeholder-list"><span /><span /><span /></div></div></section>
        <section id="settings" className="dashboard-panel"><div className="panel-heading"><div><h3>Hospital settings</h3><p>Hospital profile and account settings require backend authentication and profile APIs.</p></div><span className="panel-status">Awaiting backend API</span></div><div className="empty-state"><span className="empty-icon"><Icon name="settings" /></span><h4>Settings are not connected yet</h4><p>No settings action is presented as functional until the backend supports hospital accounts.</p></div></section>
      </main></div>
  </div>
}

function Stat({ label, value, detail, icon }: { label: string; value: string; detail: string; icon: 'inbox' | 'clock' | 'hospital' | 'check' }) { return <article className="dashboard-stat"><span className="dashboard-stat-icon"><Icon name={icon} /></span><div><p>{label}</p><strong>{value}</strong><small>{detail}</small></div></article> }
function BloodRequestView({ request }: { request: BloodRequest }) { return <div className="blood-request-view"><div className="blood-request-summary"><strong>{request.blood_group}</strong><span>{request.units_needed} units</span><em>{request.blood_request_state}</em></div><p>{request.message}</p><div className="donor-list">{request.candidates.length ? request.candidates.map((candidate) => <div key={candidate.match_id}><span className="candidate-avatar">D</span><span><strong>Donor #{candidate.donor_id}</strong><small>{candidate.rank} · {candidate.approx_distance_km} km away</small></span><em>{candidate.state}</em></div>) : <small>No donor candidates returned.</small>}</div></div> }
function getErrorMessage(error: unknown) { if (error instanceof ApiError) { if (error.status === 404) return 'No matching emergency or blood request was found.'; if (error.status === 409) return 'The case state changed. Refresh and try again.'; if (error.status === 422) return 'Check the request ID and form values.' } return 'Could not reach the backend. Try again.' }
