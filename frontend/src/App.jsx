import { useEffect, useRef, useState } from 'react'

import AccountSettings from './components/AccountSettings.jsx'
import BookingForm from './components/BookingForm.jsx'
import LoginForm from './components/LoginForm.jsx'
import PreferencesControls from './components/PreferencesControls.jsx'
import RegistrationForm from './components/RegistrationForm.jsx'
import StaffClinicAccess from './components/StaffClinicAccess.jsx'
import StaffDashboard from './components/StaffDashboard.jsx'
import TicketStatus from './components/TicketStatus.jsx'
import { useAuth } from './context/AuthContext.jsx'
import { usePreferences } from './context/PreferencesContext.jsx'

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
  const [isRegistering, setIsRegistering] = useState(false)
  const { t } = usePreferences()

  return (
    <main className="login-page min-h-screen px-4 py-8 sm:px-6 sm:py-10">
      <div className="mx-auto mb-4 flex max-w-6xl justify-end">
        <PreferencesControls />
      </div>
      <div className="login-card mx-auto grid min-h-[min(760px,calc(100vh-5rem))] max-w-6xl overflow-hidden rounded-[2rem] bg-white shadow-soft lg:grid-cols-[1.05fr_.95fr]">
        <section className="login-hero relative flex flex-col justify-between overflow-hidden p-8 text-white sm:p-12">
          <div className="login-orb login-orb-one absolute -right-24 -top-20 h-80 w-80 rounded-full border border-white/10" />
          <div className="login-orb login-orb-two absolute -right-4 top-8 h-56 w-56 rounded-full border border-white/10" />
          <div className="relative flex items-center gap-3">
            <BrandMark />
            <div>
              <p className="font-display text-lg font-semibold">DZ-MedQueue</p>
              <p className="text-xs text-white/60">{t('Votre temps compte.')}</p>
            </div>
          </div>
          <div className="relative my-16 max-w-lg">
            <p className="mb-4 text-xs font-bold uppercase tracking-[0.22em] text-teal-200">
              {t('La file, en toute simplicité')}
            </p>
            <h1 className="font-display text-4xl font-semibold leading-tight sm:text-5xl">
              {t('Moins d’attente. Plus de sérénité.')}
            </h1>
            <p className="mt-5 max-w-md text-base leading-7 text-white/70">
              {t(
                'Réservez votre ticket à distance et suivez votre passage au cabinet, sans attendre sur place.',
              )}
            </p>
          </div>
          <p className="relative text-xs text-white/45">
            {t('Une expérience simple pour les patients et les équipes médicales.')}
          </p>
        </section>
        <section className="login-form-side flex items-center px-6 py-10 sm:px-12 lg:px-14">
          <div className="mx-auto w-full max-w-sm">
            <p className="text-sm font-semibold text-teal">
              {t(isRegistering ? 'Nouveau patient' : 'Bienvenue')}
            </p>
            <h2 className="mt-2 font-display text-3xl font-semibold text-ink">
              {t(isRegistering ? 'Créez votre compte' : 'Connectez-vous')}
            </h2>
            <p className="mb-8 mt-2 text-sm leading-6 text-slate-500">
              {t(
                isRegistering
                  ? 'Inscrivez-vous avec votre e-mail et réservez directement votre visite.'
                  : 'Connectez-vous avec votre e-mail ou votre nom d’utilisateur.',
              )}
            </p>
            {isRegistering ? <RegistrationForm /> : <LoginForm />}
            <button
              className="button-secondary mt-4 w-full"
              type="button"
              onClick={() => setIsRegistering((current) => !current)}
            >
              {t(isRegistering ? 'J’ai déjà un compte' : 'Créer un compte patient')}
            </button>
          </div>
        </section>
      </div>
    </main>
  )
}

const patientPages = [
  { id: 'book', label: 'Réserver une visite', shortLabel: 'Réserver', icon: 'calendar' },
  { id: 'tickets', label: 'Mes tickets', shortLabel: 'Tickets', icon: 'ticket' },
  { id: 'settings', label: 'Paramètres du compte', shortLabel: 'Compte', icon: 'settings' },
]

const staffPages = [
  { id: 'queue', label: 'File d’attente', shortLabel: 'File', icon: 'queue' },
  { id: 'clinic-access', label: 'Accès aux cabinets', shortLabel: 'Cabinets', icon: 'clinic' },
  { id: 'settings', label: 'Paramètres du compte', shortLabel: 'Compte', icon: 'settings' },
]

const doctorPages = [
  { id: 'queue', label: 'Tableau médecin', shortLabel: 'Tableau', icon: 'queue' },
  { id: 'clinic-access', label: 'Mon cabinet & équipe', shortLabel: 'Mon cabinet', icon: 'clinic' },
  { id: 'settings', label: 'Profil médical', shortLabel: 'Profil', icon: 'settings' },
]

function NavigationIcon({ name }) {
  const paths = {
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="3" />
        <path d="M16 3v4M8 3v4M3 10h18M8 14h.01M12 14h.01M16 14h.01" />
      </>
    ),
    ticket: (
      <>
        <path d="M4 7a2 2 0 0 0 0 4v2a2 2 0 0 0 0 4h16v-4a2 2 0 0 1 0-4V5H4v2Z" />
        <path d="M13 8v1M13 12v1M13 16v1" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="m19.4 15 .1.1a1.7 1.7 0 0 1-2.4 2.4l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a1.7 1.7 0 0 1-3.4 0v-.2a1.7 1.7 0 0 0-2.9-1.2l-.1.1a1.7 1.7 0 1 1-2.4-2.4l.1-.1a1.7 1.7 0 0 0-1.2-2.9H4a1.7 1.7 0 0 1 0-3.4h.2a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a1.7 1.7 0 1 1 2.4-2.4l.1.1a1.7 1.7 0 0 0 2.9-1.2V4a1.7 1.7 0 0 1 3.4 0v.2a1.7 1.7 0 0 0 2.9 1.2l.1-.1a1.7 1.7 0 1 1 2.4 2.4l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.2a1.7 1.7 0 0 1 0 3.4h-.2a1.7 1.7 0 0 0-1.2 2.9Z" />
      </>
    ),
    queue: (
      <>
        <path d="M4 6h16M4 12h16M4 18h10" />
        <circle cx="18" cy="18" r="2" />
      </>
    ),
    clinic: (
      <>
        <path d="M3 21h18M5 21V7l7-4 7 4v14M9 10h.01M15 10h.01M9 14h.01M15 14h.01M10 21v-4h4v4" />
      </>
    ),
  }
  return (
    <svg
      className="h-5 w-5 shrink-0"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  )
}

function WorkspaceNavigation({ pages, activePage, onNavigate, linksEnabled = true }) {
  const { t } = usePreferences()
  return (
    <nav className="space-y-2" aria-label={t('Pages de l’espace')}>
      {pages.map((item) => (
        <a
          key={item.id}
          className={`nav-link ${activePage === item.id ? 'nav-link-active' : ''}`}
          href={`#/${item.id}`}
          aria-current={activePage === item.id ? 'page' : undefined}
          title={t(item.label)}
          tabIndex={linksEnabled ? undefined : -1}
          onClick={onNavigate}
        >
          <NavigationIcon name={item.icon} />
          <span className="nav-link-label">{t(item.label)}</span>
          <span className="nav-arrow" aria-hidden="true">
            ↗
          </span>
        </a>
      ))}
    </nav>
  )
}

function PageHeading({ eyebrow, title, description, badge }) {
  const { t } = usePreferences()
  return (
    <div className="page-heading page-enter mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-teal">{t(eyebrow)}</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          {t(title)}
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
          {t(description)}
        </p>
      </div>
      {badge && (
        <span className="rounded-full border border-teal/10 bg-white/80 px-4 py-2 text-xs font-semibold text-teal shadow-sm">
          {t(badge)}
        </span>
      )}
    </div>
  )
}

function PatientWorkspace({ page }) {
  const { t } = usePreferences()
  if (page === 'tickets') {
    return (
      <>
        <PageHeading
          eyebrow="Votre suivi"
          title="Vos tickets, en un coup d’œil"
          description="Suivez votre position et votre heure de passage estimée. La file s’actualise automatiquement."
          badge="Actualisation automatique"
        />
        <div className="surface-card page-enter p-5 sm:p-7">
          <TicketStatus />
        </div>
      </>
    )
  }
  if (page === 'settings') {
    return (
      <>
        <PageHeading
          eyebrow="Espace personnel"
          title="Vos paramètres"
          description="Gérez vos coordonnées et la sécurité de votre compte."
        />
        <AccountSettings />
      </>
    )
  }
  return (
    <>
      <PageHeading
        eyebrow="Espace patient"
        title="Prenez soin de votre temps"
        description="Trouvez votre cabinet, choisissez votre médecin et réservez une place sans patienter sur place."
        badge="Simplement, à votre rythme"
      />
      <div className="booking-layout page-enter">
        <section className="surface-card p-5 sm:p-7">
          <div className="mb-6 flex items-start gap-4">
            <div className="section-icon" aria-hidden="true">
              <NavigationIcon name="calendar" />
            </div>
            <div>
              <h2 className="font-display text-xl font-semibold text-ink">
                {t('Préparez votre visite')}
              </h2>
              <p className="mt-1 text-sm leading-6 text-slate-500">
                {t('Quelques étapes suffisent pour réserver votre passage.')}
              </p>
            </div>
          </div>
          <BookingForm
            onBooked={() => {
              window.location.hash = '#/tickets'
            }}
          />
        </section>
        <aside className="booking-aside">
          <div className="welcome-card">
            <span className="welcome-sparkle" aria-hidden="true">
              ✦
            </span>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/65">
              {t('Un peu de sérénité')}
            </p>
            <h2 className="mt-3 font-display text-2xl font-semibold leading-tight text-white">
              {t('Vous avancez à votre rythme.')}
            </h2>
            <p className="mt-3 text-sm leading-6 text-white/75">
              {t(
                'Votre ticket vous accompagne. Consultez votre position à tout moment, sans rester dans la salle d’attente.',
              )}
            </p>
          </div>
          <div className="surface-card p-5">
            <p className="text-sm font-semibold text-ink">{t('Comment ça marche ?')}</p>
            <ol className="mt-4 space-y-3 text-sm text-slate-600">
              <li className="guide-step">
                <span>1</span> {t('Choisissez un cabinet')}
              </li>
              <li className="guide-step">
                <span>2</span> {t('Trouvez votre médecin')}
              </li>
              <li className="guide-step">
                <span>3</span> {t('Choisissez une journée et un motif')}
              </li>
              <li className="guide-step">
                <span>4</span> {t('Suivez votre ticket depuis votre espace')}
              </li>
            </ol>
          </div>
        </aside>
      </div>
    </>
  )
}

function StaffWorkspace({ role, page }) {
  if (page === 'settings') {
    return (
      <>
        <PageHeading
          eyebrow="Espace personnel"
          title={role === 'DOCTOR' ? 'Profil & sécurité' : 'Vos paramètres'}
          description="Mettez à jour vos coordonnées et sécurisez votre compte."
        />
        <AccountSettings />
      </>
    )
  }
  if (page === 'clinic-access') {
    return (
      <>
        <PageHeading
          eyebrow="Votre réseau professionnel"
          title={role === 'DOCTOR' ? 'Mon cabinet et mon équipe' : 'Accès aux cabinets'}
          description={
            role === 'DOCTOR'
              ? 'Gérez votre équipe, vos demandes et vos journées de consultation.'
              : 'Rejoignez une équipe ou gérez les demandes d’accès de votre cabinet.'
          }
        />
        <StaffClinicAccess role={role} />
      </>
    )
  }
  return (
    <>
      <PageHeading
        eyebrow={role === 'DOCTOR' ? 'Espace médecin' : 'Espace secrétariat'}
        title={role === 'DOCTOR' ? 'Votre espace de consultation' : 'La file, sous contrôle'}
        description={
          role === 'DOCTOR'
            ? 'Pilotez vos journées, suivez la file et consultez les informations partagées par vos patients.'
            : 'Gardez une vue claire sur les passages et accompagnez chaque patient au bon moment.'
        }
        badge="Mise à jour en direct"
      />
      <StaffDashboard />
    </>
  )
}

function WorkspaceShell({ role, activePage, children }) {
  const { logout } = useAuth()
  const { t } = usePreferences()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const mobileMenuButtonRef = useRef(null)
  const mobileSidebarRef = useRef(null)
  const pages = role === 'PATIENT' ? patientPages : role === 'DOCTOR' ? doctorPages : staffPages
  const menuLabel =
    role === 'DOCTOR'
      ? 'MENU MÉDECIN'
      : role === 'SECRETARY'
        ? 'MENU SECRÉTARIAT'
        : 'MENU PRINCIPAL'

  const closeMobileMenu = () => {
    setMobileMenuOpen(false)
    mobileMenuButtonRef.current?.focus()
  }

  useEffect(() => {
    if (!mobileMenuOpen) return

    const drawer = mobileSidebarRef.current
    drawer?.querySelector('.nav-link')?.focus()

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false)
        mobileMenuButtonRef.current?.focus()
        return
      }

      if (event.key !== 'Tab' || !drawer) return
      const focusable = Array.from(
        drawer.querySelectorAll('a[href]:not([tabindex="-1"]), button:not([disabled])'),
      )
      if (focusable.length === 0) return

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [mobileMenuOpen])

  const renderBrandLockup = (onClick, linksEnabled = true) => (
    <a
      className="brand-lockup"
      href={`#/${role === 'PATIENT' ? 'book' : 'queue'}`}
      onClick={onClick}
      tabIndex={linksEnabled ? undefined : -1}
    >
      <BrandMark />
      <span>
        <strong>DZ-MedQueue</strong>
        <small>{t('Votre temps compte.')}</small>
      </span>
    </a>
  )

  const renderSidebarContent = (onNavigate, linksEnabled = true) => (
    <>
      <div className="sidebar-caption">{t(menuLabel)}</div>
      <WorkspaceNavigation
        pages={pages}
        activePage={activePage}
        onNavigate={onNavigate}
        linksEnabled={linksEnabled}
      />
      <div className="sidebar-note">
        <span className="online-dot" aria-hidden="true" />
        <div>
          <strong>{t('Votre espace est prêt')}</strong>
          <p>{t('Vos informations restent protégées.')}</p>
        </div>
      </div>
      <div className="sidebar-footer">{t('Une expérience plus humaine, chaque jour.')}</div>
    </>
  )

  return (
    <div className="workspace-shell">
      <aside className="workspace-sidebar" aria-label={t(menuLabel)}>
        {renderBrandLockup()}
        {renderSidebarContent()}
      </aside>

      <div className="workspace-main">
        <header className="workspace-topbar">
          <div className="mobile-header">
            <button
              ref={mobileMenuButtonRef}
              className="mobile-menu-toggle"
              type="button"
              aria-label={t(mobileMenuOpen ? 'Fermer le menu' : 'Ouvrir le menu')}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-navigation-drawer"
              onClick={() => setMobileMenuOpen((isOpen) => !isOpen)}
            >
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                {mobileMenuOpen ? (
                  <path d="m6 6 12 12M18 6 6 18" />
                ) : (
                  <path d="M4 7h16M4 12h16M4 17h16" />
                )}
              </svg>
            </button>
            <div className="mobile-brand">
              <BrandMark />
              <span>DZ-MedQueue</span>
            </div>
          </div>
          <div className="topbar-context">
            <span className="topbar-dot" /> {t('Espace')}{' '}
            {t(role === 'PATIENT' ? 'patient' : role === 'DOCTOR' ? 'médecin' : 'secrétariat')}
          </div>
          <div className="topbar-actions">
            <a
              className="profile-shortcut"
              href="#/settings"
              aria-label={t('Ouvrir les paramètres du compte')}
            >
              <span className="profile-shortcut-avatar">
                {role === 'PATIENT' ? 'P' : role === 'DOCTOR' ? 'M' : 'S'}
              </span>
              <span className="profile-shortcut-label">{t('Mon compte')}</span>
            </a>
            <button className="logout-button" type="button" onClick={logout}>
              {t('Déconnexion')}
            </button>
          </div>
        </header>
        <main className="workspace-content" key={activePage}>
          {children}
          <footer className="workspace-footer">
            <span>DZ-MedQueue</span>
            <span>{t('Votre temps compte. Prenez soin de vous.')}</span>
          </footer>
        </main>
      </div>
      <div
        className={`mobile-menu-layer ${mobileMenuOpen ? 'mobile-menu-layer-open' : ''}`}
        aria-hidden={!mobileMenuOpen}
      >
        {mobileMenuOpen && (
          <button
            className="mobile-menu-backdrop"
            type="button"
            aria-label={t('Fermer le menu')}
            tabIndex={-1}
            onClick={closeMobileMenu}
          />
        )}
        <aside
          ref={mobileSidebarRef}
          id="mobile-navigation-drawer"
          className="mobile-sidebar"
          role={mobileMenuOpen ? 'dialog' : undefined}
          aria-modal={mobileMenuOpen || undefined}
          aria-label={t(menuLabel)}
        >
          <div className="mobile-sidebar-header">
            {renderBrandLockup(closeMobileMenu, mobileMenuOpen)}
            <button
              className="mobile-sidebar-close"
              type="button"
              aria-label={t('Fermer le menu')}
              tabIndex={mobileMenuOpen ? undefined : -1}
              onClick={closeMobileMenu}
            >
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          <div className="mobile-sidebar-content">
            {renderSidebarContent(closeMobileMenu, mobileMenuOpen)}
          </div>
        </aside>
      </div>
    </div>
  )
}

function readPageFromHash() {
  return window.location.hash.replace(/^#\/?/, '')
}

export default function App() {
  const { accessToken, role } = useAuth()
  const [page, setPage] = useState(readPageFromHash)

  useEffect(() => {
    function syncPage() {
      setPage(readPageFromHash())
    }
    window.addEventListener('hashchange', syncPage)
    return () => window.removeEventListener('hashchange', syncPage)
  }, [])

  useEffect(() => {
    if (!accessToken) return
    const allowedPages = role === 'PATIENT' ? patientPages : staffPages
    if (!allowedPages.some((item) => item.id === page)) {
      window.location.hash = `#/${role === 'PATIENT' ? 'book' : 'queue'}`
    }
  }, [accessToken, page, role])

  if (!accessToken) return <LoginPage />

  return (
    <WorkspaceShell role={role} activePage={page}>
      {role === 'PATIENT' ? (
        <PatientWorkspace page={page} />
      ) : (
        <StaffWorkspace role={role} page={page} />
      )}
    </WorkspaceShell>
  )
}
