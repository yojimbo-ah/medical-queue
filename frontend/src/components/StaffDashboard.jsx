import { useCallback, useEffect, useMemo, useState } from 'react'

import { apiRequest } from '../api/client.js'
import { EmptyState, ErrorMessage, Loading } from './Feedback.jsx'

const statusLabels = {
  EN_ATTENTE: 'En attente',
  APPELE: 'Appelé',
  EN_CONSULTATION: 'En consultation',
  TERMINE: 'Terminé',
  ABSENT: 'Absent',
}

const reasonLabels = {
  CONTROLE: 'Contrôle · 10 min',
  CONSULTATION: 'Consultation · 20 min',
  URGENCE: 'Urgence · prioritaire',
}

const actionMessages = {
  call: 'Patient appelé.',
  start: 'Consultation démarrée.',
  complete: 'Consultation terminée.',
  absent: 'Patient marqué absent.',
  delay: 'Délai ajouté à la file.',
}

function currentAlgerianDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Algiers',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const part = (type) => parts.find((item) => item.type === type)?.value
  return `${part('year')}-${part('month')}-${part('day')}`
}

function formatDay(value) {
  return new Date(`${value}T12:00:00`).toLocaleDateString('fr-DZ', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Africa/Algiers',
  })
}

function formatTime(value) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('fr-DZ', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Algiers',
  }).format(new Date(value))
}

function actionErrorMessage(error) {
  if (error.statusCode === 403) return 'Cette action est réservée à l’équipe du cabinet.'
  if (error.statusCode === 404) return 'Ce ticket ou cette journée n’est plus disponible.'
  if (error.statusCode === 409) return error.message || 'Le ticket a changé d’état. Actualisez la file.'
  if (error.statusCode >= 500) return 'Le serveur a rencontré un problème. La file est conservée, réessayez.'
  return error.message || 'Action impossible. Vérifiez les informations et réessayez.'
}

function QueueTicket({ ticket, canCall, busy, onAction }) {
  const [minutes, setMinutes] = useState(5)
  const terminal = ticket.status === 'TERMINE' || ticket.status === 'ABSENT'

  return (
    <article className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal">
            Ticket #{ticket.daily_number} · {ticket.patient_username}
          </p>
          <h3 className="mt-2 font-display text-xl font-semibold text-ink">
            {ticket.specialty_name}
          </h3>
          <p className="mt-1 text-sm text-slate-500">{reasonLabels[ticket.visit_reason]}</p>
        </div>
        <span
          className={`status-pill ${
            ticket.visit_reason === 'URGENCE' && ticket.status === 'EN_ATTENTE'
              ? 'bg-amber-100 text-amber-800'
              : 'bg-mint text-teal'
          }`}
        >
          {statusLabels[ticket.status] || ticket.status}
        </span>
      </div>

      <div className="mt-5 grid gap-3 rounded-2xl bg-paper px-4 py-3 text-sm sm:grid-cols-3">
        <p><span className="text-slate-500">Position </span><strong>#{ticket.queue_position || '—'}</strong></p>
        <p><span className="text-slate-500">Heure estimée </span><strong>{formatTime(ticket.estimated_start_at)}</strong></p>
        <p><span className="text-slate-500">Retard </span><strong>{ticket.delay_minutes} min</strong></p>
      </div>

      {!terminal && (
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {ticket.status === 'EN_ATTENTE' && canCall && (
            <button
              className="button-primary"
              type="button"
              disabled={busy}
              onClick={() => onAction('call', ticket)}
            >
              Appeler le patient
            </button>
          )}
          {ticket.status === 'APPELE' && (
            <>
              <button
                className="button-primary"
                type="button"
                disabled={busy}
                onClick={() => onAction('start', ticket)}
              >
                Démarrer la consultation
              </button>
              <button
                className="button-secondary"
                type="button"
                disabled={busy}
                onClick={() => onAction('absent', ticket)}
              >
                Marquer absent
              </button>
            </>
          )}
          {ticket.status === 'EN_CONSULTATION' && (
            <button
              className="button-primary"
              type="button"
              disabled={busy}
              onClick={() => onAction('complete', ticket)}
            >
              Terminer la consultation
            </button>
          )}
          <form
            className="flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              onAction('delay', ticket, Number(minutes))
            }}
          >
            <label className="sr-only" htmlFor={`delay-${ticket.id}`}>Ajouter un délai en minutes</label>
            <input
              className="w-20 rounded-xl border border-slate-200 px-3 py-2 text-sm"
              id={`delay-${ticket.id}`}
              type="number"
              min="1"
              max="1440"
              value={minutes}
              onChange={(event) => setMinutes(event.target.value)}
              disabled={busy}
            />
            <button className="button-secondary" type="submit" disabled={busy || !minutes}>
              Ajouter un délai
            </button>
          </form>
        </div>
      )}
    </article>
  )
}

export default function StaffDashboard() {
  const [days, setDays] = useState([])
  const [selectedDayId, setSelectedDayId] = useState('')
  const [dayDate, setDayDate] = useState(currentAlgerianDate)
  const [queue, setQueue] = useState([])
  const [isLoadingDays, setIsLoadingDays] = useState(true)
  const [isLoadingQueue, setIsLoadingQueue] = useState(false)
  const [isCreatingDay, setIsCreatingDay] = useState(false)
  const [busyTicketId, setBusyTicketId] = useState(null)
  const [dayError, setDayError] = useState('')
  const [queueError, setQueueError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')

  const selectedDay = useMemo(
    () => days.find((day) => day.id.toString() === selectedDayId),
    [days, selectedDayId],
  )
  const activeTicket = queue.find(
    (ticket) => ticket.status === 'APPELE' || ticket.status === 'EN_CONSULTATION',
  )
  const firstWaitingTicket = queue.find((ticket) => ticket.status === 'EN_ATTENTE')

  const loadDays = useCallback(async () => {
    setDayError('')
    try {
      const result = await apiRequest('consultation-days/')
      setDays(result)
      setSelectedDayId((current) => {
        if (current && result.some((day) => day.id.toString() === current)) return current
        return result.find((day) => day.is_open)?.id.toString() || result[0]?.id.toString() || ''
      })
    } catch (error) {
      setDayError(error.message || 'Impossible de charger les journées du cabinet.')
    } finally {
      setIsLoadingDays(false)
    }
  }, [])

  const loadQueue = useCallback(async (showLoading = false) => {
    if (!selectedDayId) {
      setQueue([])
      return
    }
    if (showLoading) setIsLoadingQueue(true)
    try {
      const result = await apiRequest(`consultation-days/${selectedDayId}/queue/`)
      setQueue(result)
      setQueueError('')
    } catch (error) {
      setQueueError(error.message || 'Impossible d’actualiser la file.')
    } finally {
      setIsLoadingQueue(false)
    }
  }, [selectedDayId])

  useEffect(() => {
    loadDays()
  }, [loadDays])

  useEffect(() => {
    if (!selectedDayId) return undefined
    loadQueue(true)
    const intervalId = window.setInterval(() => loadQueue(), 8000)
    return () => window.clearInterval(intervalId)
  }, [loadQueue, selectedDayId])

  async function createDay(event) {
    event.preventDefault()
    setIsCreatingDay(true)
    setDayError('')
    setNotice('')
    try {
      const created = await apiRequest('consultation-days/', {
        method: 'POST',
        body: { date: dayDate },
      })
      setSelectedDayId(created.id.toString())
      setNotice(`Journée du ${formatDay(created.date)} ouverte.`)
      await loadDays()
    } catch (error) {
      setDayError(error.message || 'Impossible d’ouvrir cette journée.')
    } finally {
      setIsCreatingDay(false)
    }
  }

  async function performAction(action, ticket, minutes) {
    const path = `tickets/${ticket.id}/${action}/`
    setBusyTicketId(ticket.id)
    setActionError('')
    setNotice('')
    try {
      await apiRequest(path, {
        method: 'POST',
        ...(action === 'delay' ? { body: { minutes } } : {}),
      })
      setNotice(actionMessages[action])
      await loadQueue()
    } catch (error) {
      setActionError(actionErrorMessage(error))
      if (error.statusCode === 404) await loadDays()
    } finally {
      setBusyTicketId(null)
    }
  }

  return (
    <section className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-teal">Espace équipe</p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-ink sm:text-4xl">
            Gestion de la file
          </h1>
        </div>
        <span className="rounded-full bg-mint px-4 py-2 text-xs font-semibold text-teal">
          Actualisation toutes les 8 secondes
        </span>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="font-display text-lg font-semibold text-ink">Journée de consultation</h2>
          <ErrorMessage>{dayError}</ErrorMessage>
          {isLoadingDays ? (
            <Loading label="Chargement des journées…" />
          ) : (
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <label className="min-w-52 flex-1 space-y-2 text-sm font-semibold text-ink">
                Journées ouvertes ou récentes
                <select
                  className="form-input"
                  value={selectedDayId}
                  onChange={(event) => setSelectedDayId(event.target.value)}
                  disabled={days.length === 0}
                >
                  {days.length === 0 && <option value="">Aucune journée</option>}
                  {days.map((day) => (
                    <option key={day.id} value={day.id}>
                      {formatDay(day.date)}{day.is_open ? '' : ' · clôturée'}
                    </option>
                  ))}
                </select>
              </label>
              <form className="flex flex-wrap items-end gap-2" onSubmit={createDay}>
                <label className="space-y-2 text-sm font-semibold text-ink">
                  Ouvrir une journée
                  <input
                    className="form-input"
                    type="date"
                    value={dayDate}
                    onChange={(event) => setDayDate(event.target.value)}
                    required
                  />
                </label>
                <button className="button-primary" type="submit" disabled={isCreatingDay}>
                  {isCreatingDay ? 'Ouverture…' : 'Ouvrir'}
                </button>
              </form>
            </div>
          )}
          {selectedDay && (
            <p className="mt-4 text-xs text-slate-500">
              Journée sélectionnée : {formatDay(selectedDay.date)} · {selectedDay.is_open ? 'ouverte' : 'clôturée'}
            </p>
          )}
        </section>

        <section className="flex flex-col justify-center rounded-3xl bg-ink p-6 text-white">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-200">En ce moment</p>
          <p className="mt-2 font-display text-3xl font-semibold">{queue.length}</p>
          <p className="mt-1 text-sm text-white/65">patient{queue.length === 1 ? '' : 's'} dans la file active</p>
          <div className="mt-5 border-t border-white/10 pt-4">
            <p className="text-xs text-white/55">Patient en cours</p>
            <p className="mt-1 font-semibold">
              {activeTicket ? `#${activeTicket.daily_number} · ${activeTicket.patient_username}` : 'Aucun'}
            </p>
          </div>
        </section>
      </div>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold text-ink">File d’attente</h2>
            {selectedDay && <p className="mt-1 text-sm text-slate-500">{formatDay(selectedDay.date)}</p>}
          </div>
          <button className="button-secondary" type="button" onClick={() => loadQueue()} disabled={!selectedDayId}>
            Actualiser
          </button>
        </div>
        {notice && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
            {notice}
          </div>
        )}
        <ErrorMessage>{actionError || queueError}</ErrorMessage>
        {isLoadingQueue ? (
          <Loading label="Chargement de la file…" />
        ) : !selectedDayId ? (
          <EmptyState title="Aucune journée sélectionnée">
            Ouvrez une journée de consultation pour commencer à gérer les tickets.
          </EmptyState>
        ) : queue.length === 0 ? (
          <EmptyState title="La file est vide">Les nouveaux tickets apparaîtront ici automatiquement.</EmptyState>
        ) : (
          <div className="space-y-3">
            {queue.map((ticket) => (
              <QueueTicket
                key={ticket.id}
                ticket={ticket}
                canCall={!activeTicket && firstWaitingTicket?.id === ticket.id}
                busy={busyTicketId === ticket.id}
                onAction={performAction}
              />
            ))}
          </div>
        )}
      </section>
    </section>
  )
}