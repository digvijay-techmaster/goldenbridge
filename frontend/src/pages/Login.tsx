import { type FormEvent, type ReactNode, useState } from 'react'
import { Link } from 'react-router-dom'
import { isValidEmail } from '../utils/validation'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError('')
    if (!isValidEmail(email)) return setError('Enter a valid email address, for example name@example.com.')
    if (password.length < 8) return setError('Password must contain at least 8 characters.')
    setBusy(true)
    await Promise.resolve()
    setBusy(false)
    setError('Login is not available yet. The backend has no authentication endpoint, token/session contract, or role authorization API.')
  }

  return <AuthLayout eyebrow="Welcome back" title="Sign in to GoldenBridge" subtitle="Access for hospitals, blood banks, donors and administrators will be enabled when backend authentication is available."><form className="auth-form" onSubmit={submit} noValidate><label>Email address<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" autoComplete="email" /></label><label>Password<span className="auth-password-field"><input type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" autoComplete="current-password" /><button type="button" onClick={() => setShowPassword(!showPassword)}>{showPassword ? 'Hide' : 'Show'}</button></span></label>{error && <p className="auth-error" role="alert">{error}</p>}<button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Checking…' : 'Log in'}</button></form><p className="auth-switch">New to GoldenBridge? <Link to="/register">Create an account</Link></p></AuthLayout>
}

function AuthLayout({ eyebrow, title, subtitle, children }: { eyebrow: string; title: string; subtitle: string; children: ReactNode }) { return <div className="auth-page"><div className="auth-brand"><Link to="/"><span className="brand-mark">♥</span><span>Golden<span>Bridge</span></span></Link></div><div className="auth-card"><p className="eyebrow text-red">{eyebrow}</p><h1>{title}</h1><p className="auth-subtitle">{subtitle}</p><div className="auth-backend-note"><strong>Authentication setup required</strong><span>There is no real login API connected yet. Credentials are never sent or stored by this page.</span></div>{children}</div><Link to="/" className="auth-return">← Return to public homepage</Link></div> }
