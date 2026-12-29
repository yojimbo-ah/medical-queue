import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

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

function formatDay(value, locale) {
  return new Date(`${value}T12:00:00`).toLocaleDateString(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Africa/Algiers',
  })
}

function formatTime(value, locale) {
  if (!value) return '—'
  return new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Algiers',
  }).format(new Date(value))
}

function actionErrorMessage(error, t) {
  if (error.statusCode === 403) return t('Cette action est réservée à l’équipe du cabinet.')
  if (error.statusCode === 404) return t('Ce ticket ou cette journée n’est plus disponible.')
  if (error.statusCode === 409)
    return t(error.message || 'Le ticket a changé d’état. Actualisez la file.')
  if (error.statusCode >= 500)
    return t('Le serveur a rencontré un problème. La file est conservée, réessayez.')
  return t(error.message || 'Action impossible. Vérifiez les informations et réessayez.')
}

function QueueTicket({ ticket, canCall, busy, onAction }) {
  const { t, locale } = usePreferences()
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
          <p className="mt-1 text-sm text-slate-500">{t(reasonLabels[ticket.visit_reason])}</p>
        </div>
        <span
          className={`status-pill ${
            ticket.visit_reason === 'URGENCE' && ticket.status === 'EN_ATTENTE'
              ? 'bg-amber-100 text-amber-800'
              : 'bg-mint text-teal'
          }`}
        >
          {t(statusLabels[ticket.status] || ticket.status)}
        </span>
      </div>

      <div className="mt-5 grid gap-3 rounded-2xl bg-paper px-4 py-3 text-sm sm:grid-cols-3">
        <p>
          <span className="text-slate-500">{t('Position')} </span>
          <strong>#{ticket.queue_position || '—'}</strong>
        </p>
        <p>
          <span className="text-slate-500">{t('Heure estimée')} </span>
          <strong>{formatTime(ticket.estimated_start_at, locale)}</strong>
        </p>
        <p>
          <span className="text-slate-500">{t('Retard')} </span>
          <strong>{ticket.delay_minutes} min</strong>
        </p>
      </div>

      {ticket.shared_medical_conditions && (
        <section
          className="mt-4 rounded-2xl border border-teal/15 bg-teal/5 px-4 py-3"
          aria-label={t('Informations médicales partagées')}
        >
          <h4 className="text-sm font-semibold text-ink">
            {t('Informations médicales partagées par le patient')}
          </h4>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">
            {ticket.shared_medical_conditions}
          </p>
        </section>
      )}

      {!terminal && (
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {ticket.status === 'EN_ATTENTE' && canCall && (
            <button
              className="button-primary"
              type="button"
              disabled={busy}
              onClick={() => onAction('call', ticket)}
            >
              {t('Appeler le patient')}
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
                {t('Démarrer la consultation')}
              </button>
              <button
                className="button-secondary"
                type="button"
                disabled={busy}
                onClick={() => onAction('absent', ticket)}
              >
                {t('Marquer absent')}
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
              {t('Terminer la consultation')}
            </button>
          )}
          <form
            className="flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              onAction('delay', ticket, Number(minutes))
            }}
          >
            <label className="sr-only" htmlFor={`delay-${ticket.id}`}>
              {t('Ajouter un délai en minutes')}
            </label>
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
              {t('Ajouter un délai')}
            </button>
          </form>
        </div>
      )}
    </article>
  )
}

export default function StaffDashboard() {
  const { t, locale } = usePreferences()
  const [days, setDays] = useState([])
  const [memberships, setMemberships] = useState([])
  const [selectedClinicId, setSelectedClinicId] = useState('')
  const [doctors, setDoctors] = useState([])
  const [selectedDoctorId, setSelectedDoctorId] = useState('')
  const [selectedDayId, setSelectedDayId] = useState('')
  const [dayDate, setDayDate] = useState(currentAlgerianDate)
  const [queue, setQueue] = useState([])
  const [isLoadingDays, setIsLoadingDays] = useState(true)
  const [isLoadingClinics, setIsLoadingClinics] = useState(true)
  const [isLoadingDoctors, setIsLoadingDoctors] = useState(false)
  const [isLoadingQueue, setIsLoadingQueue] = useState(false)
  const [isCreatingDay, setIsCreatingDay] = useState(false)
  const [busyTicketId, setBusyTicketId] = useState(null)
  const [dayError, setDayError] = useState('')
  const [clinicError, setClinicError] = useState('')
  const [queueError, setQueueError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const queueRequestId = useRef(0)

  const selectedDay = useMemo(
    () => days.find((day) => day.id.toString() === selectedDayId),
    [days, selectedDayId],
  )
  const clinicDays = useMemo(
    () =>
      days.filter(
        (day) =>
          day.clinic?.toString() === selectedClinicId &&
          day.doctor?.toString() === selectedDoctorId,
      ),
    [days, selectedClinicId, selectedDoctorId],
  )
  const activeTicket = queue.find(
    (ticket) => ticket.status === 'APPELE' || ticket.status === 'EN_CONSULTATION',
  )
  const firstWaitingTicket = queue.find((ticket) => ticket.status === 'EN_ATTENTE')

  useEffect(() => {
    setSelectedDayId((current) => {
      if (current && clinicDays.some((day) => day.id.toString() === current)) return current
      return (
        clinicDays.find((day) => day.is_open)?.id.toString() || clinicDays[0]?.id.toString() || ''
      )
    })
  }, [clinicDays])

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

  const loadClinicMemberships = useCallback(async () => {
    setClinicError('')
    try {
      const result = await apiRequest('clinics/mine/')
      setMemberships(result)
      setSelectedClinicId((current) => {
        if (current && result.some((item) => item.clinic.toString() === current)) return current
        return result[0]?.clinic?.toString() || ''
      })
    } catch (error) {
      setClinicError(error.message || 'Impossible de charger vos cabinets.')
    } finally {
      setIsLoadingClinics(false)
    }
  }, [])

  const loadQueue = useCallback(
    async (showLoading = false) => {
      const requestId = ++queueRequestId.current
      const day = days.find((item) => item.id.toString() === selectedDayId)
      if (
        !day ||
        day.clinic?.toString() !== selectedClinicId ||
        day.doctor?.toString() !== selectedDoctorId
      ) {
        setQueue([])
        setQueueError('')
        setIsLoadingQueue(false)
        return
      }
      if (showLoading) setIsLoadingQueue(true)
      try {
        const result = await apiRequest(`consultation-days/${selectedDayId}/queue/`)
        if (requestId !== queueRequestId.current) return
        setQueue(result)
        setQueueError('')
      } catch (error) {
        if (requestId !== queueRequestId.current) return
        setQueueError(error.message || 'Impossible d’actualiser la file.')
      } finally {
        if (requestId === queueRequestId.current) setIsLoadingQueue(false)
      }
    },
    [days, selectedClinicId, selectedDayId, selectedDoctorId],
  )

  useEffect(() => {
    loadDays()
  }, [loadDays])

  useEffect(() => {
    loadClinicMemberships()
  }, [loadClinicMemberships])

  useEffect(() => {
    if (!selectedClinicId) {
      setDoctors([])
      setSelectedDoctorId('')
      return undefined
    }
    let active = true
    setIsLoadingDoctors(true)
    setClinicError('')
    apiRequest(`clinics/${selectedClinicId}/doctors/`)
      .then((result) => {
        if (!active) return
        setDoctors(result)
        setSelectedDoctorId((current) =>
          result.some((doctor) => doctor.doctor_id.toString() === current)
            ? current
            : result[0]?.doctor_id?.toString() || '',
        )
      })
      .catch((error) => {
        if (active)
          setClinicError(error.message || 'Impossible de charger les médecins du cabinet.')
      })
      .finally(() => {
        if (active) setIsLoadingDoctors(false)
      })
    return () => {
      active = false
    }
  }, [selectedClinicId])

  useEffect(() => {
    if (!selectedDayId) {
      setQueue([])
      setIsLoadingQueue(false)
      return undefined
    }
    loadQueue(true)
    const intervalId = window.setInterval(() => loadQueue(), 8000)
    return () => {
      window.clearInterval(intervalId)
      queueRequestId.current += 1
    }
  }, [loadQueue, selectedDayId])

  async function createDay(event) {
    event.preventDefault()
    setIsCreatingDay(true)
    setDayError('')
    setNotice('')
    try {
      const created = await apiRequest('consultation-days/', {
        method: 'POST',
        body: {
          date: dayDate,
          clinic: Number(selectedClinicId),
          doctor: Number(selectedDoctorId),
        },
      })
      setSelectedDayId(created.id.toString())
      setNotice(`${t('Journée ouverte le')} ${formatDay(created.date, locale)}.`)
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
      setNotice(t(actionMessages[action]))
      await loadQueue()
    } catch (error) {
      setActionError(actionErrorMessage(error, t))
      if (error.statusCode === 404) await loadDays()
    } finally {
      setBusyTicketId(null)
    }
  }

  return (
    <section className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-teal">
            {t('Espace équipe')}
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-ink sm:text-4xl">
            {t('Gestion de la file')}
          </h1>
        </div>
        <span className="rounded-full bg-mint px-4 py-2 text-xs font-semibold text-teal">
          {t('Actualisation toutes les 8 secondes')}
        </span>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="font-display text-lg font-semibold text-ink">
            {t('Journée de consultation')}
          </h2>
          <ErrorMessage>{dayError}</ErrorMessage>
          <ErrorMessage>{clinicError}</ErrorMessage>
          {isLoadingDays || isLoadingClinics ? (
            <Loading label="Chargement des cabinets et journées…" />
          ) : memberships.length === 0 ? (
            <EmptyState title="Aucun cabinet associé">
              {t(
                'Rejoignez un cabinet ou envoyez une demande d’ouverture avant de créer une journée.',
              )}
            </EmptyState>
          ) : (
            <>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="block space-y-2 text-sm font-semibold text-ink">
                  {t('Cabinet')}
                  <select
                    className="form-input"
                    value={selectedClinicId}
                    onChange={(event) => {
                      setSelectedClinicId(event.target.value)
                      setSelectedDayId('')
                    }}
                    required
                  >
                    {memberships.map((membership) => (
                      <option key={membership.clinic} value={membership.clinic}>
                        {membership.clinic_name} · {membership.city}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-2 text-sm font-semibold text-ink">
                  {t('Médecin')}
                  <select
                    className="form-input"
                    value={selectedDoctorId}
                    onChange={(event) => {
                      setSelectedDoctorId(event.target.value)
                      setSelectedDayId('')
                    }}
                    disabled={isLoadingDoctors || doctors.length === 0}
                    required
                  >
                    {doctors.length === 0 && <option value="">{t('Aucun médecin')}</option>}
                    {doctors.map((doctor) => (
                      <option key={doctor.doctor_id} value={doctor.doctor_id}>
                        Dr. {doctor.name} · {doctor.specialty_name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="block space-y-2 text-sm font-semibold text-ink">
                  {t('Journées de ce médecin')}
                  <select
                    className="form-input"
                    value={selectedDayId}
                    onChange={(event) => setSelectedDayId(event.target.value)}
                    disabled={clinicDays.length === 0}
                  >
                    {clinicDays.length === 0 && (
                      <option value="">{t('Aucune journée ouverte')}</option>
                    )}
                    {clinicDays.map((day) => (
                      <option key={day.id} value={day.id}>
                        {formatDay(day.date, locale)}
                        {day.is_open ? '' : ` · ${t('clôturée')}`}
                      </option>
                    ))}
                  </select>
                </label>
                <form className="flex flex-wrap items-end gap-2" onSubmit={createDay}>
                  <label className="space-y-2 text-sm font-semibold text-ink">
                    {t('Ouvrir la file aujourd’hui')}
                    <input
                      className="form-input"
                      type="date"
                      min={currentAlgerianDate()}
                      max={currentAlgerianDate()}
                      value={dayDate}
                      onChange={(event) => setDayDate(event.target.value)}
                      required
                    />
                  </label>
                  <button
                    className="button-primary"
                    type="submit"
                    disabled={
                      isCreatingDay || isLoadingDoctors || !selectedClinicId || !selectedDoctorId
                    }
                  >
                    {t(isCreatingDay ? 'Ouverture…' : 'Ouvrir')}
                  </button>
                </form>
              </div>
            </>
          )}
          {selectedDay && (
            <p className="mt-4 text-xs text-slate-500">
              {t('Journée sélectionnée :')} {selectedDay.clinic_name || t('Cabinet non associé')} ·
              Dr. {selectedDay.doctor_name || t('Médecin')} · {formatDay(selectedDay.date, locale)}{' '}
              · {t(selectedDay.is_open ? 'ouverte' : 'clôturée')}
            </p>
          )}
        </section>

        <section className="flex flex-col justify-center rounded-3xl bg-panel p-6 text-white">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-200">
            {t('En ce moment')}
          </p>
          <p className="mt-2 font-display text-3xl font-semibold">{queue.length}</p>
          <p className="mt-1 text-sm text-white/65">
            {t(queue.length === 1 ? 'patient dans la file active' : 'patients dans la file active')}
          </p>
          <div className="mt-5 border-t border-white/10 pt-4">
            <p className="text-xs text-white/55">{t('Patient en cours')}</p>
            <p className="mt-1 font-semibold">
              {activeTicket
                ? `#${activeTicket.daily_number} · ${activeTicket.patient_username}`
                : t('Aucun')}
            </p>
          </div>
        </section>
      </div>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold text-ink">{t('File d’attente')}</h2>
            {selectedDay && (
              <p className="mt-1 text-sm text-slate-500">{formatDay(selectedDay.date, locale)}</p>
            )}
          </div>
          <button
            className="button-secondary"
            type="button"
            onClick={() => loadQueue()}
            disabled={!selectedDayId}
          >
            {t('Actualiser')}
          </button>
        </div>
        {notice && (
          <div
            className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
            role="status"
          >
            {t(notice)}
          </div>
        )}
        <ErrorMessage>{actionError || queueError}</ErrorMessage>
        {isLoadingQueue ? (
          <Loading label="Chargement de la file…" />
        ) : !selectedDayId ? (
          <EmptyState title="Aucune journée sélectionnée">
            {t('Ouvrez une journée de consultation pour commencer à gérer les tickets.')}
          </EmptyState>
        ) : queue.length === 0 ? (
          <EmptyState title="La file est vide">
            {t('Les nouveaux tickets apparaîtront ici automatiquement.')}
          </EmptyState>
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
