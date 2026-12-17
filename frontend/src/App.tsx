import type { ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import Call112Bar from './components/Call112Bar'
import Home from './pages/Home'
import ReportEmergency from './pages/ReportEmergency'
import TrackCase from './pages/TrackCase'
import TrackLookup from './pages/TrackLookup'
import HospitalDashboard from './pages/HospitalDashboard'
import BloodBankDashboard from './pages/BloodBankDashboard'
import BloodBankProfile from './pages/BloodBankProfile'
import DonorDashboard from './pages/DonorDashboard'
import AdminDashboard from './pages/AdminDashboard'
import Login from './pages/Login'
import Register from './pages/Register'

export default function App() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Call112Bar />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/report" element={<PageShell><ReportEmergency /></PageShell>} />
        <Route path="/track" element={<PageShell><TrackLookup /></PageShell>} />
        <Route path="/track/:token" element={<PageShell><TrackCase /></PageShell>} />
        <Route path="/hospital/dashboard" element={<HospitalDashboard />} />
        <Route path="/blood-bank/dashboard" element={<BloodBankDashboard />} />
        <Route path="/blood-bank/profile" element={<BloodBankProfile />} />
        <Route path="/donor/dashboard" element={<DonorDashboard />} />
        <Route path="/admin/dashboard" element={<AdminDashboard />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  )
}

function PageShell({ children }: { children: ReactNode }) {
  return <main className="mx-auto max-w-xl px-4 py-6">{children}</main>
}
