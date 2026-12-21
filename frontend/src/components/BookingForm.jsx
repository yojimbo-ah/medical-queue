import { useEffect, useState } from 'react'

import { apiRequest } from '../api/client.js'
import { EmptyState, ErrorMessage, Loading } from './Feedback.jsx'

const visitReasons = [
  { value: 'CONTROLE', label: 'Contrôle', duration: '10 min' },
  { value: 'CONSULTATION', label: 'Consultation', duration: '20 min' },
  { value: 'URGENCE', label: 'Urgence', duration: 'Prioritaire · 20 min' },
]

function formatDay(value) {
  return new Date(`${value}T12:00:00`).toLocaleDateString('fr-DZ', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Africa/Algiers',
  })
}

export default function BookingForm({ onBooked }) {
  const [clinics, setClinics] = useState([])
  const [clinicSearch, setClinicSearch] = useState('')
  const [clinicId, setClinicId] = useState('')
  const [doctors, setDoctors] = useState([])
  const [doctorSearch, setDoctorSearch] = useState('')
  const [doctorId, setDoctorId] = useState('')
  const [days, setDays] = useState([])
  const [dayId, setDayId] = useState('')
  const [reason, setReason] = useState('CONSULTATION')
  const [isLoadingClinics, setIsLoadingClinics] = useState(true)
  const [isLoadingDoctors, setIsLoadingDoctors] = useState(false)
  const [isLoadingDays, setIsLoadingDays] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const timerId = window.setTimeout(async () => {
      setIsLoadingClinics(true)
      setError('')
      try {
        const query = encodeURIComponent(clinicSearch.trim())
        const result = await apiRequest(`clinics/?search=${query}`)
        if (active) setClinics(result)
      } catch (requestError) {
        if (active) setError(requestError.message || 'Impossible de rechercher les cabinets.')
      } finally {
        if (active) setIsLoadingClinics(false)
      }
    }, 250)
    return () => {
      active = false
      window.clearTimeout(timerId)
    }
  }, [clinicSearch])

  useEffect(() => {
    if (!clinicId) {
      setDoctors([])
      setDoctorId('')
      setDays([])
      setDayId('')
      return undefined
    }

    let active = true
    setIsLoadingDoctors(true)
    setError('')
    setDoctors([])
    setDoctorId('')
    setDays([])
    setDayId('')
    const query = encodeURIComponent(doctorSearch.trim())
    apiRequest(`clinics/${clinicId}/doctors/?search=${query}`)
      .then((result) => {
        if (active) setDoctors(result)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Impossible de charger les médecins.')
      })
      .finally(() => {
        if (active) setIsLoadingDoctors(false)
      })
    return () => {
      active = false
    }
  }, [clinicId, doctorSearch])

  useEffect(() => {
    if (!clinicId || !doctorId) {
      setDays([])
      setDayId('')
      return undefined
    }

    let active = true
    setIsLoadingDays(true)
    setError('')
    setDays([])
    setDayId('')
    apiRequest(`consultation-days/open/?clinic=${clinicId}&doctor=${doctorId}`)
      .then((result) => {
        if (!active) return
        setDays(result)
        setDayId(result[0]?.id?.toString() || '')
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Impossible de charger les disponibilités.')
      })
      .finally(() => {
        if (active) setIsLoadingDays(false)
      })
    return () => {
      active = false
    }
  }, [clinicId, doctorId])

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)
    try {
      const ticket = await apiRequest('tickets/', {
        method: 'POST',
        body: {
          consultation_day: Number(dayId),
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

  return (
    <form className="space-y-5" onSubmit={handleSubmit}>
      <ErrorMessage>{error}</ErrorMessage>
      <label className="block space-y-2 text-sm font-semibold text-ink">
        Rechercher un cabinet
        <input
          className="form-input"
          type="search"
          value={clinicSearch}
          onChange={(event) => {
            setClinicSearch(event.target.value)
            setClinicId('')
          }}
          placeholder="Nom du cabinet, ville ou adresse"
        />
      </label>
      {isLoadingClinics ? (
        <Loading label="Recherche des cabinets…" />
      ) : clinics.length === 0 ? (
        <EmptyState title="Aucun cabinet trouvé">
          Aucun cabinet approuvé ne correspond à cette recherche. Essayez un autre nom ou une autre ville.
        </EmptyState>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {clinics.map((clinic) => (
            <button
              key={clinic.id}
              className={`rounded-2xl border p-4 text-left transition ${
                clinicId === clinic.id.toString()
                  ? 'border-teal bg-mint ring-2 ring-teal/10'
                  : 'border-slate-200 bg-white hover:border-teal/50'
              }`}
              type="button"
              aria-pressed={clinicId === clinic.id.toString()}
              onClick={() => setClinicId(clinic.id.toString())}
            >
              <span className="block font-semibold text-ink">{clinic.name}</span>
              <span className="mt-1 block text-sm text-slate-500">{clinic.city} · {clinic.address}</span>
            </button>
          ))}
        </div>
      )}

      {clinicId && (
        <section className="space-y-4 rounded-2xl bg-paper p-4 sm:p-5">
          <label className="block space-y-2 text-sm font-semibold text-ink">
            Rechercher un médecin dans ce cabinet
            <input
              className="form-input"
              type="search"
              value={doctorSearch}
              onChange={(event) => {
                setDoctorSearch(event.target.value)
                setDoctorId('')
              }}
              placeholder="Nom ou spécialité"
            />
          </label>
          {isLoadingDoctors ? (
            <Loading label="Chargement des médecins…" />
          ) : doctors.length === 0 ? (
            <EmptyState title="Aucun médecin disponible">
              Aucun médecin approuvé ne correspond à votre recherche dans ce cabinet.
            </EmptyState>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {doctors.map((doctor) => (
                <button
                  key={doctor.doctor_id}
                  className={`rounded-2xl border p-4 text-left transition ${
                    doctorId === doctor.doctor_id.toString()
                      ? 'border-teal bg-white ring-2 ring-teal/10'
                      : 'border-slate-200 bg-white hover:border-teal/50'
                  }`}
                  type="button"
                  aria-pressed={doctorId === doctor.doctor_id.toString()}
                  onClick={() => setDoctorId(doctor.doctor_id.toString())}
                >
                  <span className="block font-semibold text-ink">Dr. {doctor.name}</span>
                  <span className="mt-1 block text-sm text-slate-500">{doctor.specialty_name}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {doctorId && (
        isLoadingDays ? (
          <Loading label="Chargement des disponibilités…" />
        ) : days.length === 0 ? (
          <EmptyState title="Aucune journée ouverte">
            Ce médecin n’a pas encore ouvert de file pour aujourd’hui. Vous pourrez réserver dès qu’une
            journée sera disponible.
          </EmptyState>
        ) : (
          <label className="block space-y-2 text-sm font-semibold text-ink">
            Journée de consultation
            <select className="form-input" value={dayId} onChange={(event) => setDayId(event.target.value)} required>
              {days.map((day) => (
                <option key={day.id} value={day.id}>
                  {formatDay(day.date)}
                </option>
              ))}
            </select>
          </label>
        )
      )}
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
      <button className="button-primary" type="submit" disabled={isSubmitting || !dayId}>
        {isSubmitting ? 'Réservation…' : 'Prendre un ticket'}
      </button>
    </form>
  )
}