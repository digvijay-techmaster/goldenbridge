import { type FormEvent, useState } from 'react'
import { Link } from 'react-router-dom'
import { isValidEmail, isValidPhone } from '../utils/validation'

type Profile = { name: string; email: string; phone: string; address: string; contactPerson: string }

const EMPTY_PROFILE: Profile = { name: '', email: '', phone: '', address: '', contactPerson: '' }

export default function BloodBankProfile() {
  const [mobileNav, setMobileNav] = useState(false)
  const [profile, setProfile] = useState<Profile>(EMPTY_PROFILE)
  const [savedProfile, setSavedProfile] = useState<Profile>(EMPTY_PROFILE)
  const [message, setMessage] = useState('')

  function update(field: keyof Profile, value: string) {
    setProfile((current) => ({ ...current, [field]: value }))
    setMessage('')
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!profile.name.trim()) return setMessage('Enter a blood bank name.')
    if (!profile.contactPerson.trim()) return setMessage('Enter a contact person.')
    if (!isValidEmail(profile.email)) return setMessage('Enter a valid email address.')
    if (!isValidPhone(profile.phone)) return setMessage('Enter a valid phone number with 7–15 digits.')
    if (!profile.address.trim()) return setMessage('Enter a blood bank address.')
    setSavedProfile(profile)
    setMessage('Changes saved for this session only. The current backend has no profile update API, so they will not persist after refresh.')
  }

  function cancel() {
    setProfile(savedProfile)
    setMessage('Unsaved changes were cancelled.')
  }

  return <div className="dashboard-shell blood-bank-shell"><aside className={`dashboard-sidebar ${mobileNav ? 'dashboard-sidebar-open' : ''}`}><div className="dashboard-brand"><span className="brand-mark"><span className="profile-brand-mark">♥</span></span><span>Golden<span>Bridge</span></span></div><div className="dashboard-role"><span className="role-avatar blood-role-avatar">BB</span><div><strong>Blood bank staff</strong><small>Operations portal</small></div></div><nav className="dashboard-nav" aria-label="Blood bank profile"><Link to="/blood-bank/dashboard">▦ Overview</Link><Link className="dashboard-nav-active" to="/blood-bank/profile">⚙ Profile</Link></nav><div className="dashboard-sidebar-footer"><div className="secure-note"><span>🔒</span><span><strong>Secure workspace</strong><small>Role-based access ready</small></span></div><Link to="/" className="dashboard-exit">← Return to public site</Link></div></aside><div className="dashboard-content"><header className="dashboard-topbar"><button className="dashboard-menu" onClick={() => setMobileNav(!mobileNav)} aria-label="Toggle navigation">☰</button><div><p className="dashboard-kicker">Blood bank operations</p><h1>Blood bank profile</h1></div><div className="dashboard-user"><span className="role-avatar blood-role-avatar">BB</span><span>Blood bank staff</span></div></header><main className="dashboard-main profile-main"><div className="dashboard-page-heading"><div><p className="dashboard-kicker">Organization details</p><h2>Profile settings</h2><p>Manage the contact information shown to your operations team.</p></div></div><div className="profile-api-warning"><span>i</span><div><strong>Frontend-only profile form</strong><p>No blood-bank profile API is available in the current backend. Fields begin blank and saved changes are kept only until this page is refreshed.</p></div></div><form className="profile-form-card" onSubmit={save}><div className="profile-form-header"><div><h3>Blood bank information</h3><p>Enter details for this browser session. Do not use this form for sensitive patient information.</p></div><span className="panel-status">Not connected to backend</span></div><div className="profile-fields"><ProfileField label="Blood bank name" value={profile.name} onChange={(value) => update('name', value)} placeholder="Enter blood bank name" /><ProfileField label="Contact person" value={profile.contactPerson} onChange={(value) => update('contactPerson', value)} placeholder="Enter contact person" /><ProfileField label="Email address" type="email" value={profile.email} onChange={(value) => update('email', value)} placeholder="name@example.com" /><ProfileField label="Phone number" type="tel" value={profile.phone} onChange={(value) => update('phone', value)} placeholder="Enter phone number" /><label className="profile-field profile-field-wide">Address<textarea value={profile.address} onChange={(event) => update('address', event.target.value)} placeholder="Enter blood bank address" rows={4} /></label></div><div className="profile-actions"><button type="button" className="button button-secondary" onClick={cancel}>Cancel</button><button type="submit" className="button button-primary">Save changes</button></div>{message && <p className="profile-message">{message}</p>}</form></main></div></div>
}

function ProfileField({ label, value, onChange, placeholder, type = 'text' }: { label: string; value: string; onChange: (value: string) => void; placeholder: string; type?: string }) { return <label className="profile-field">{label}<input type={type} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} /></label> }
