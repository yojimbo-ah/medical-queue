import { useState } from 'react'

import BookingForm from './components/BookingForm.jsx'
import LoginForm from './components/LoginForm.jsx'
import StaffClinicAccess from './components/StaffClinicAccess.jsx'
import StaffDashboard from './components/StaffDashboard.jsx'
import TicketStatus from './components/TicketStatus.jsx'
import { useAuth } from './context/AuthContext.jsx'

function BrandMark() {
  return (
    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal text-white shadow-lg shadow-teal/20">
      <svg viewBox="0 0 32 32" className="h-7 w-7" fill="none" aria-hidden="true">
        <path d="M16 5v22M5 16h22" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
        <circle cx="16" cy="16" r="13" stroke="currentColor" strokeWidth="1.5" opacity=".55" />
      </svg>
    </div>
  )
}

function LoginPage() {
  return (
    <main className="min-h-screen bg-paper px-4 py-10 sm:px-6">
      <div className="mx-auto grid min-h-[min(760px,calc(100vh-5rem))] max-w-6xl overflow-hidden rounded-[2rem] bg-white shadow-soft lg:grid-cols-[1.05fr_.95fr]">
        <section className="relative flex flex-col justify-between overflow-hidden bg-ink p-8 text-white sm:p-12">
          <div className="absolute -right-24 -top-20 h-80 w-80 rounded-full border border-white/10" />
          <div className="absolute -right-4 top-8 h-56 w-56 rounded-full border border-white/10" />
          <div className="relative flex items-center gap-3">
            <BrandMark />
            <div>
              <p className="font-display text-lg font-semibold">DZ-MedQueue</p>
              <p className="text-xs text-white/60">Votre temps compte.</p>
            </div>
          </div>
          <div className="relative my-16 max-w-lg">
            <p className="mb-4 text-xs font-bold uppercase tracking-[0.22em] text-teal-200">La file, en toute simplicité</p>
            <h1 className="font-display text-4xl font-semibold leading-tight sm:text-5xl">
              Moins d’attente. Plus de sérénité.
            </h1>
            <p className="mt-5 max-w-md text-base leading-7 text-white/70">
              Réservez votre ticket à distance et suivez votre passage au cabinet, sans attendre sur place.
            </p>
          </div>
          <p className="relative text-xs text-white/45">Une expérience simple pour les patients et les équipes médicales.</p>
        </section>
        <section className="flex items-center px-6 py-10 sm:px-12 lg:px-14">
          <div className="mx-auto w-full max-w-sm">
            <p className="text-sm font-semibold text-teal">Bienvenue</p>
            <h2 className="mt-2 font-display text-3xl font-semibold text-ink">Connectez-vous</h2>
            <p className="mb-8 mt-2 text-sm leading-6 text-slate-500">
              Utilisez les identifiants fournis par votre cabinet.
            </p>
            <LoginForm />
          </div>
        </section>
      </div>
    </main>
  )
}

function PatientWorkspace() {
  const [activeTab, setActiveTab] = useState('book')
  const [notice, setNotice] = useState('')

  function handleBooked(ticket) {
    setNotice(`Votre ticket #${ticket.daily_number} est réservé.`)
    setActiveTab('tickets')
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-teal">Espace patient</p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-ink sm:text-4xl">
            Bonjour, bienvenue.
          </h1>
        </div>
        <span className="rounded-full bg-mint px-4 py-2 text-xs font-semibold text-teal">Votre suivi santé</span>
      </div>
      {notice && (
        <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
          {notice}
        </div>
      )}
      <div className="mt-8 border-b border-slate-200">
        <div className="flex gap-6" role="tablist" aria-label="Espace patient">
          <button
            className={`tab-button ${activeTab === 'book' ? 'tab-button-active' : ''}`}
            type="button"
            role="tab"
            aria-selected={activeTab === 'book'}
            onClick={() => setActiveTab('book')}
          >
            Réserver un ticket
          </button>
          <button
            className={`tab-button ${activeTab === 'tickets' ? 'tab-button-active' : ''}`}
            type="button"
            role="tab"
            aria-selected={activeTab === 'tickets'}
            onClick={() => setActiveTab('tickets')}
          >
            Mes tickets
          </button>
        </div>
      </div>
      <section className="mt-7 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        {activeTab === 'book' ? (
          <>
            <h2 className="font-display text-xl font-semibold text-ink">Préparez votre visite</h2>
            <p className="mb-6 mt-2 text-sm leading-6 text-slate-500">
              Recherchez un cabinet, choisissez un médecin et un motif. Les urgences sont prioritaires.
            </p>
            <BookingForm onBooked={handleBooked} />
          </>
        ) : (
          <>
            <h2 className="font-display text-xl font-semibold text-ink">Vos tickets</h2>
            <p className="mb-6 mt-2 text-sm leading-6 text-slate-500">
              Votre position et l’heure estimée sont actualisées automatiquement.
            </p>
            <TicketStatus />
          </>
        )}
      </section>
    </>
  )
}

function StaffWorkspace({ role }) {
  const { logout } = useAuth()
  const [activeSection, setActiveSection] = useState('queue')
  return (
    <main className="min-h-screen bg-paper px-4 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-6xl">
        <header className="mb-12 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <BrandMark />
            <div>
              <p className="font-display font-semibold text-ink">DZ-MedQueue</p>
              <p className="text-xs text-slate-500">Espace {role === 'DOCTOR' ? 'médecin' : 'secrétariat'}</p>
            </div>
          </div>
          <button className="button-secondary" type="button" onClick={logout}>Déconnexion</button>
        </header>
        <nav className="mb-8 flex gap-6 border-b border-slate-200" role="tablist" aria-label="Espace équipe">
          <button
            className={`tab-button ${activeSection === 'queue' ? 'tab-button-active' : ''}`}
            type="button"
            role="tab"
            aria-selected={activeSection === 'queue'}
            aria-controls="staff-panel"
            onClick={() => setActiveSection('queue')}
          >
            File d’attente
          </button>
          <button
            className={`tab-button ${activeSection === 'access' ? 'tab-button-active' : ''}`}
            type="button"
            role="tab"
            aria-selected={activeSection === 'access'}
            aria-controls="staff-panel"
            onClick={() => setActiveSection('access')}
          >
            Accès aux cabinets
          </button>
        </nav>
        <section id="staff-panel" role="tabpanel" className="min-w-0">
          {activeSection === 'queue' ? <StaffDashboard /> : <StaffClinicAccess role={role} />}
        </section>
      </div>
    </main>
  )
}

export default function App() {
  const { accessToken, role, logout } = useAuth()
  if (!accessToken) return <LoginPage />
  if (role !== 'PATIENT') return <StaffWorkspace role={role} />

  return (
    <main className="min-h-screen bg-paper px-4 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-5xl">
        <header className="mb-12 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <BrandMark />
            <div>
              <p className="font-display font-semibold text-ink">DZ-MedQueue</p>
              <p className="text-xs text-slate-500">File d’attente du cabinet</p>
            </div>
          </div>
          <button className="button-secondary" type="button" onClick={logout}>Déconnexion</button>
        </header>
        <PatientWorkspace />
      </div>
    </main>
  )
}