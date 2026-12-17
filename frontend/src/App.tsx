import { Route, Routes } from 'react-router-dom'
import Call112Bar from './components/Call112Bar'
import ReportEmergency from './pages/ReportEmergency'
import TrackCase from './pages/TrackCase'

export default function App() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Call112Bar />
      <main className="mx-auto max-w-xl px-4 py-6">
        <Routes>
          <Route path="/" element={<ReportEmergency />} />
          <Route path="/track/:token" element={<TrackCase />} />
        </Routes>
      </main>
    </div>
  )
}
