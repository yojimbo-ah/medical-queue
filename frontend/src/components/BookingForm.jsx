import { useEffect, useState } from 'react'

import { apiRequest } from '../api/client.js'
import { EmptyState, ErrorMessage, Loading } from './Feedback.jsx'

const visitReasons = [
  { value: 'CONTROLE', label: 'Contrôle', duration: '10 min' },
  { value: 'CONSULTATION', label: 'Consultation', duration: '20 min' },
  { value: 'URGENCE', label: 'Urgence', duration: 'Prioritaire · 20 min' },
]

export default function BookingForm({ onBooked }) {
  const [specialties, setSpecialties] = useState([])
  const [days, setDays] = useState([])
  const [specialtyId, setSpecialtyId] = useState('')
  const [dayId, setDayId] = useState('')
  const [reason, setReason] = useState('CONSULTATION')
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([apiRequest('specialties/'), apiRequest('consultation-days/open/')])
      .then(([specialtyData, dayData]) => {
        if (!active) return
        setSpecialties(specialtyData)
        setDays(dayData)
        setSpecialtyId(specialtyData[0]?.id?.toString() || '')
        setDayId(dayData[0]?.id?.toString() || '')
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Impossible de charger le formulaire.')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)
    try {
      const ticket = await apiRequest('tickets/', {
        method: 'POST',
        body: {
          consultation_day: Number(dayId),
          specialty: Number(specialtyId),
          visit_reason: reason,
        },
      })
      onBooked(ticket)
    } catch (requestError) {
      setError(requestError.message || 'La réservation a échoué. Réessayez.')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isLoading) return <Loading label="Chargement des disponibilités…" />
  if (error && specialties.length === 0) return <ErrorMessage>{error}</ErrorMessage>
  if (days.length === 0) {
    return (
      <>
        <ErrorMessage>{error}</ErrorMessage>
        <EmptyState title="Aucune journée ouverte">
          Le cabinet n’a pas encore ouvert de file pour aujourd’hui. Vous pourrez réserver dès qu’une
          journée sera disponible.
        </EmptyState>
      </>
    )
  }
  if (specialties.length === 0) {
    return <EmptyState title="Spécialités indisponibles">Contactez le cabinet pour obtenir de l’aide.</EmptyState>
  }

  return (
    <form className="space-y-5" onSubmit={handleSubmit}>
      <ErrorMessage>{error}</ErrorMessage>
      <label className="block space-y-2 text-sm font-semibold text-ink">
        Spécialité
        <select
          className="form-input"
          value={specialtyId}
          onChange={(event) => setSpecialtyId(event.target.value)}
          required
        >
          {specialties.map((specialty) => (
            <option key={specialty.id} value={specialty.id}>
              {specialty.name} · durée moyenne {specialty.average_duration_minutes} min
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-2 text-sm font-semibold text-ink">
        Journée de consultation
        <select className="form-input" value={dayId} onChange={(event) => setDayId(event.target.value)} required>
          {days.map((day) => (
            <option key={day.id} value={day.id}>
              {new Date(`${day.date}T12:00:00`).toLocaleDateString('fr-DZ', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                timeZone: 'Africa/Algiers',
              })}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-ink">Motif de visite</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {visitReasons.map((visitReason) => (
            <label
              key={visitReason.value}
              className={`cursor-pointer rounded-2xl border p-4 transition ${
                reason === visitReason.value
                  ? 'border-teal bg-mint ring-2 ring-teal/10'
                  : 'border-slate-200 bg-white hover:border-teal/50'
              }`}
            >
              <input
                className="sr-only"
                type="radio"
                name="visit_reason"
                value={visitReason.value}
                checked={reason === visitReason.value}
                onChange={() => setReason(visitReason.value)}
              />
              <span className="block font-semibold text-ink">{visitReason.label}</span>
              <span className="mt-1 block text-xs text-slate-500">{visitReason.duration}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <button className="button-primary" type="submit" disabled={isSubmitting || !dayId || !specialtyId}>
        {isSubmitting ? 'Réservation…' : 'Prendre un ticket'}
      </button>
    </form>
  )
}