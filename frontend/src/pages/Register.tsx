import { type FormEvent, type ReactNode, useState } from 'react'
import { Link } from 'react-router-dom'
import { isValidEmail, isValidPhone } from '../utils/validation'

type Role = 'donor' | 'hospital_staff' | 'bloodbank_staff'

export default function Register() {
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirmPassword: '', role: '' as Role | '' })
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const update = (field: keyof typeof form, value: string) => { setForm((current) => ({ ...current, [field]: value })); setError('') }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError('')
    if (!form.name.trim()) return setError('Enter your full name.')
    if (!isValidEmail(form.email)) return setError('Enter a valid email address, for example name@example.com.')
    if (!isValidPhone(form.phone)) return setError('Enter a valid phone number with 7–15 digits.')
    if (!form.role) return setError('Choose an account role.')
    if (form.password.length < 8) return setError('Password must contain at least 8 characters.')
    if (form.password !== form.confirmPassword) return setError('Passwords do not match.')
    setBusy(true); await Promise.resolve(); setBusy(false)
    setError('Registration is not available yet. The backend has no registration endpoint or secure password/session flow.')
  }

  return <AuthLayout eyebrow="Join the network" title="Create your account" subtitle="Choose the role you need. Role selection is only a form field until backend authentication and authorization are implemented."><form className="auth-form" onSubmit={submit} noValidate><label>Full name<input value={form.name} onChange={(event) => update('name', event.target.value)} placeholder="Your name" autoComplete="name" /></label><div className="auth-two-columns"><label>Email address<input type="email" value={form.email} onChange={(event) => update('email', event.target.value)} placeholder="you@example.com" autoComplete="email" /></label><label>Phone number<input type="tel" value={form.phone} onChange={(event) => update('phone', event.target.value)} placeholder="Your phone number" autoComplete="tel" /></label></div><label>Role<select value={form.role} onChange={(event) => update('role', event.target.value)}><option value="">Select a role</option><option value="donor">Donor</option><option value="hospital_staff">Hospital staff</option><option value="bloodbank_staff">Blood bank staff</option></select></label><div className="auth-two-columns"><PasswordField label="Password" value={form.password} show={showPassword} onChange={(value) => update('password', value)} onToggle={() => setShowPassword(!showPassword)} /><PasswordField label="Confirm password" value={form.confirmPassword} show={showConfirm} onChange={(value) => update('confirmPassword', value)} onToggle={() => setShowConfirm(!showConfirm)} /></div><p className="auth-field-note">Role-specific organization, donor, and verification fields cannot be collected safely until the backend defines their registration schema.</p>{error && <p className="auth-error" role="alert">{error}</p>}<button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Checking…' : 'Create account'}</button></form><p className="auth-switch">Already have an account? <Link to="/login">Log in</Link></p></AuthLayout>
}

function PasswordField({ label, value, show, onChange, onToggle }: { label: string; value: string; show: boolean; onChange: (value: string) => void; onToggle: () => void }) { return <label>{label}<span className="auth-password-field"><input type={show ? 'text' : 'password'} value={value} onChange={(event) => onChange(event.target.value)} placeholder="At least 8 characters" autoComplete="new-password" /><button type="button" onClick={onToggle}>{show ? 'Hide' : 'Show'}</button></span></label> }

function AuthLayout({ eyebrow, title, subtitle, children }: { eyebrow: string; title: string; subtitle: string; children: ReactNode }) { return <div className="auth-page"><div className="auth-brand"><Link to="/"><span className="brand-mark">♥</span><span>Golden<span>Bridge</span></span></Link></div><div className="auth-card"><p className="eyebrow text-red">{eyebrow}</p><h1>{title}</h1><p className="auth-subtitle">{subtitle}</p><div className="auth-backend-note"><strong>Authentication setup required</strong><span>There is no real registration API connected yet. Passwords are never sent or stored by this page.</span></div>{children}</div><Link to="/" className="auth-return">← Return to public homepage</Link></div> }
