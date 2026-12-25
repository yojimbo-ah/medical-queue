import { useCallback, useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'

import { apiRequest } from '../api/client.js'
import { usePreferences } from '../context/PreferencesContext.jsx'
import { EmptyState, ErrorMessage, Loading } from './Feedback.jsx'

const statusLabels = {
  EN_ATTENTE: 'En attente',
  APPELE: 'Appelé',
  EN_CONSULTATION: 'En consultation',
  TERMINE: 'Terminé',
  ABSENT: 'Absent',
}

function formatTime(value, locale) {
  if (!value) return 'En cours de calcul'
  return new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Algiers',
  }).format(new Date(value))
}

function TicketCard({ ticket, onChangeSharing, isUpdatingSharing }) {
  const { t, locale } = usePreferences()
  const terminal = ticket.status === 'TERMINE' || ticket.status === 'ABSENT'
  return (
    <article className="grid gap-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-[1fr_auto] sm:p-7">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal">
              Ticket #{ticket.daily_number}
            </p>
            <h3 className="mt-2 font-display text-xl font-semibold text-ink">
              {ticket.specialty_name}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              {ticket.clinic_name || t('Cabinet')}
              {ticket.doctor_name ? ` · Dr. ${ticket.doctor_name}` : ''}
            </p>
          </div>
          <span
            className={`status-pill ${terminal ? 'bg-slate-100 text-slate-600' : 'bg-mint text-teal'}`}
          >
            {t(statusLabels[ticket.status] || ticket.status)}
          </span>
        </div>
        <dl className="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
              {t('Position dans la file')}
            </dt>
            <dd className="mt-1 font-display text-2xl font-semibold text-ink">
              {ticket.queue_position ? `#${ticket.queue_position}` : terminal ? '—' : t('Calcul…')}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
              {t('Heure estimée')}
            </dt>
            <dd className="mt-1 font-display text-2xl font-semibold text-ink">
              {terminal ? '—' : t(formatTime(ticket.estimated_start_at, locale))}
            </dd>
          </div>
        </dl>
        <p className="mt-5 text-xs leading-5 text-slate-500">
          {t('Motif')}:{' '}
          {t(
            ticket.visit_reason === 'URGENCE'
              ? 'Urgence'
              : ticket.visit_reason === 'CONTROLE'
                ? 'Contrôle'
                : 'Consultation',
          )}
          {ticket.delay_minutes > 0 ? ` · ${t('délai ajouté')} : ${ticket.delay_minutes} min` : ''}
        </p>
        <div className="mt-4 rounded-2xl bg-paper p-4">
          <p className="text-sm font-semibold text-ink">
            {t('Partage des informations médicales')}
          </p>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            {ticket.share_medical_conditions
              ? t('Le médecin associé à ce ticket peut consulter vos notes médicales.')
              : t('Vos notes restent privées pour ce ticket.')}
          </p>
          {!terminal && (
            <button
              className="button-secondary mt-3"
              type="button"
              disabled={isUpdatingSharing}
              onClick={() => onChangeSharing(ticket)}
            >
              {t(
                isUpdatingSharing
                  ? 'Mise à jour…'
                  : ticket.share_medical_conditions
                    ? 'Ne plus partager'
                    : 'Partager avec mon médecin',
              )}
            </button>
          )}
        </div>
      </div>
      <div className="flex flex-col items-center justify-center rounded-2xl bg-paper p-4">
        <QRCodeSVG value={ticket.public_reference} size={132} level="M" includeMargin />
        <span className="mt-2 text-[10px] font-medium text-slate-500">
          {t('Référence du ticket')}
        </span>
      </div>
    </article>
  )
}

export default function TicketStatus() {
  const { t } = usePreferences()
  const [tickets, setTickets] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [updatingTicketId, setUpdatingTicketId] = useState(null)

  async function changeMedicalSharing(ticket) {
    setError('')
    setUpdatingTicketId(ticket.id)
    try {
      const updated = await apiRequest(`tickets/${ticket.id}/medical-sharing/`, {
        method: 'PATCH',
        body: { share_medical_conditions: !ticket.share_medical_conditions },
      })
      setTickets((current) => current.map((item) => (item.id === ticket.id ? updated : item)))
    } catch (requestError) {
      setError(requestError.message || 'Impossible de modifier le partage médical.')
    } finally {
      setUpdatingTicketId(null)
    }
  }

  const loadTickets = useCallback(async (showLoading = false) => {
    if (showLoading) setIsLoading(true)
    try {
      const result = await apiRequest('tickets/')
      setTickets(result)
      setError('')
    } catch (requestError) {
      setError(requestError.message || 'Impossible de récupérer vos tickets.')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadTickets(true)
    const intervalId = window.setInterval(() => loadTickets(), 15000)
    return () => window.clearInterval(intervalId)
  }, [loadTickets])

  if (isLoading) return <Loading label="Recherche de vos tickets…" />
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-slate-600">
          {t('Actualisation automatique toutes les 15 secondes.')}
        </p>
        <button
          className="button-secondary shrink-0"
          type="button"
          onClick={() => loadTickets(true)}
        >
          {t('Actualiser')}
        </button>
      </div>
      <ErrorMessage>{error}</ErrorMessage>
      {tickets.length === 0 ? (
        <EmptyState title="Aucun ticket pour le moment">
          {t(
            'Réservez une place dans la file pour suivre votre position et votre heure de passage estimée.',
          )}
        </EmptyState>
      ) : (
        tickets.map((ticket) => (
          <TicketCard
            key={ticket.id}
            ticket={ticket}
            onChangeSharing={changeMedicalSharing}
            isUpdatingSharing={updatingTicketId === ticket.id}
          />
        ))
      )}
    </section>
  )
}
