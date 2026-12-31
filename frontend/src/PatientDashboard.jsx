import { useState } from 'react'
import './PatientDashboard.css'
import PreferencesControls from './components/PreferencesControls.jsx'

export default function PatientDashboard({
  userName = 'Jamie Taylor',
  userInitials = 'JT',
  clinicName = 'Greenfield Clinic',
  clinics = [],
  onLogout,
  onSelectClinic,
}) {
  const [activeNav, setActiveNav] = useState('overview')
  const [search, setSearch] = useState('')

  const filteredClinics = clinics.filter((c) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      (c.name || '').toLowerCase().includes(q) ||
      (c.city || '').toLowerCase().includes(q) ||
      (c.address || '').toLowerCase().includes(q)
    )
  })

  const firstName = userName.split(' ')[0]

  return (
    <div className="mq-layout">
      {/* Sidebar gauche */}
      <aside className="mq-sidebar">
        <div className="mq-brand">
          <span className="mq-brand-icon" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 12h4l2-5 4 10 2-5h6" />
            </svg>
          </span>
          <div>
            <div className="mq-brand-title">
              DZ-Med<b>Queue</b>
            </div>
            <div className="mq-brand-sub">Clinic workspace</div>
          </div>
        </div>

        <div className="mq-clinic-card">
          <span className="mq-clinic-icon" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M3 21h18M5 21V7l7-4 7 4v14M12 10v6M9 13h6" />
            </svg>
          </span>
          <div>
            <div className="mq-clinic-name">{clinicName}</div>
            <div className="mq-clinic-type">Outpatient care</div>
          </div>
        </div>

        <div className="mq-nav-label">Workspace</div>
        <nav className="mq-nav">
          <button
            type="button"
            className={`mq-nav-btn ${activeNav === 'overview' ? 'active' : ''}`}
            onClick={() => setActiveNav('overview')}
          >
            Overview
          </button>
          <button
            type="button"
            className={`mq-nav-btn ${activeNav === 'tickets' ? 'active' : ''}`}
            onClick={() => setActiveNav('tickets')}
          >
            My tickets
          </button>
          <button
            type="button"
            className={`mq-nav-btn ${activeNav === 'checkin' ? 'active' : ''}`}
            onClick={() => setActiveNav('checkin')}
          >
            Check in
          </button>
        </nav>

        <div className="mq-sidebar-footer">
          <button type="button" className="mq-nav-btn" onClick={onLogout}>
            Déconnexion
          </button>
          <div className="mq-user-mini">
            <span className="mq-avatar">{userInitials}</span>
            <div>
              <div className="mq-clinic-name">{userName}</div>
              <div className="mq-clinic-type">Patient workspace</div>
            </div>
          </div>
        </div>
      </aside>

      {/* Contenu principal */}
      <div className="mq-main">
        <header className="mq-topbar">
          <div className="mq-breadcrumb">
            Workspace &rsaquo; <strong>Overview</strong>
          </div>
          <div className="mq-topbar-right">
            <PreferencesControls />
            <span className="mq-pill">Espace patient</span>
            <button type="button" className="mq-icon-btn" aria-label="Notifications">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
            </button>
            <button type="button" className="mq-user-btn">
              <span className="mq-avatar">{userInitials}</span>
              <span className="mq-user-meta">
                <strong>{userName}</strong>
                <span>Patient</span>
              </span>
            </button>
          </div>
        </header>

        <main className="mq-content">
          <div className="mq-header-row">
            <div>
              <div className="mq-kicker">Patient Workspace</div>
              <h1>Welcome, {firstName}.</h1>
              <p>Take a ticket, track your place, and know when it’s your turn.</p>
            </div>
            <div className="mq-date-chip">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <rect x="3" y="4" width="18" height="18" rx="2" />
                <path d="M16 2v4M8 2v4M3 10h18" />
              </svg>
              {new Date().toLocaleDateString('fr-FR', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </div>
          </div>

          <section className="mq-banner">
            <div>
              <h2>Your visit, a little simpler.</h2>
              <p>Get a ticket and follow your place in the clinic queue from here.</p>
              <button
                type="button"
                className="mq-btn-primary"
                onClick={() => document.getElementById('clinic-search')?.focus()}
              >
                Get a ticket &rarr;
              </button>
            </div>
            <div className="mq-banner-art" aria-hidden="true">
              <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <rect x="5" y="4" width="14" height="17" rx="2" />
                <path d="M9 4V2h6v2M8 13h2l1.5-3 2 6 1.5-3H17" />
              </svg>
            </div>
          </section>

          <div className="mq-mid-grid">
            <section className="mq-card">
              <h3>Préparez votre visite</h3>
              <p className="mq-card-sub">Quelques étapes suffisent pour réserver votre passage.</p>

              <div className="mq-steps">
                <div className="mq-step active">
                  <span className="mq-step-num">01</span> Cabinet
                </div>
                <div className="mq-step">
                  <span className="mq-step-num">02</span> Médecin
                </div>
                <div className="mq-step">
                  <span className="mq-step-num">03</span> Votre visite
                </div>
              </div>

              <div>
                <strong>01 Choisissez un cabinet</strong>
                <p className="mq-card-sub">Recherchez par nom, ville ou adresse.</p>
              </div>

              <div className="mq-search-box">
                <label htmlFor="clinic-search">Rechercher un cabinet</label>
                <div className="mq-search-input-wrap">
                  <input
                    id="clinic-search"
                    type="text"
                    placeholder="Ex. Alger, Cabinet El Amal"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  <span className="mq-search-icon" aria-hidden="true">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="11" cy="11" r="8" />
                      <path d="m21 21-4.3-4.3" />
                    </svg>
                  </span>
                </div>
              </div>

              {filteredClinics.length === 0 ? (
                <div className="mq-empty">
                  <strong>Aucun cabinet trouvé</strong>
                  <span>
                    Aucun cabinet approuvé ne correspond à cette recherche. Essayez un autre nom ou une autre ville.
                  </span>
                </div>
              ) : (
                <div style={{ marginTop: 14, display: 'grid', gap: 10 }}>
                  {filteredClinics.map((clinic) => (
                    <button
                      key={clinic.id}
                      type="button"
                      className="mq-stat-card"
                      style={{ textAlign: 'left', cursor: 'pointer' }}
                      onClick={() => onSelectClinic?.(clinic)}
                    >
                      <strong style={{ color: 'var(--mq-text)' }}>{clinic.name}</strong>
                      <div className="mq-stat-sub">{clinic.city || clinic.address}</div>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <aside className="mq-side-stack">
              <div className="mq-serenity-card">
                <div className="mq-serenity-tag">Un peu de sérénité</div>
                <h4>Vous avancez à votre rythme. Votre ticket vous accompagne.</h4>
                <p>Consultez votre position à tout moment, sans rester dans la salle d’attente.</p>
              </div>

              <div className="mq-card">
                <h3>Comment ça marche ?</h3>
                <ol className="mq-howto-list">
                  <li><strong>1.</strong> Choisissez un cabinet</li>
                  <li><strong>2.</strong> Trouvez votre médecin</li>
                  <li><strong>3.</strong> Choisissez une journée et un motif</li>
                  <li><strong>4.</strong> Suivez votre ticket depuis votre espace</li>
                </ol>
              </div>
            </aside>
          </div>

          <section className="mq-stats-grid">
            <div className="mq-stat-card">
              <div className="mq-stat-label">My tickets</div>
              <div className="mq-stat-value">0</div>
              <div className="mq-stat-sub">Tickets this session</div>
            </div>
            <div className="mq-stat-card">
              <div className="mq-stat-label">People ahead</div>
              <div className="mq-stat-value">—</div>
              <div className="mq-stat-sub">In the clinic queue</div>
            </div>
            <div className="mq-stat-card">
              <div className="mq-stat-label">Now serving</div>
              <div className="mq-stat-value">A-101</div>
              <div className="mq-stat-sub">Current ticket</div>
            </div>
            <div className="mq-stat-card">
              <div className="mq-stat-label">Checked in</div>
              <div className="mq-stat-value">0</div>
              <div className="mq-stat-sub">Registered arrivals</div>
            </div>
          </section>
        </main>
      </div>
    </div>
  )
}