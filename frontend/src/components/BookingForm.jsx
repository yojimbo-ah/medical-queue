import { useEffect, useState } from 'react'

import { apiRequest } from '../api/client.js'
import { usePreferences } from '../context/PreferencesContext.jsx'
import { EmptyState, ErrorMessage, Loading } from './Feedback.jsx'

const visitReasons = [
  {
    value: 'CONTROLE',
    label: 'Contrôle',
    duration: '10 min',
    description: 'Pour un suivi ou une visite de contrôle.',
  },
  {
    value: 'CONSULTATION',
    label: 'Consultation',
    duration: '20 min',
    description: 'Pour une nouvelle consultation médicale.',
  },
  {
    value: 'URGENCE',
    label: 'Urgence',
    duration: 'Prioritaire · 20 min',
    description: 'Passe avant les autres tickets en attente.',
  },
]

function formatDay(value, locale) {
  return new Date(`${value}T12:00:00`).toLocaleDateString(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Africa/Algiers',
  })
}

function formatEstimatedTime(value, locale) {
  if (!value) return 'En cours de calcul'
  return new Date(value).toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Algiers',
  })
}

export default function BookingForm({ onBooked }) {
  const { t, locale } = usePreferences()
  const [clinics, setClinics] = useState([])
  const [clinicSearch, setClinicSearch] = useState('')
  const [clinicId, setClinicId] = useState('')
  const [doctors, setDoctors] = useState([])
  const [doctorSearch, setDoctorSearch] = useState('')
  const [doctorId, setDoctorId] = useState('')
  const [days, setDays] = useState([])
  const [dayId, setDayId] = useState('')
  const [reason, setReason] = useState('CONSULTATION')
  const [shareMedicalConditions, setShareMedicalConditions] = useState(false)
  const [hasMedicalConditions, setHasMedicalConditions] = useState(false)
  const [isLoadingMedicalProfile, setIsLoadingMedicalProfile] = useState(true)
  const [medicalProfileUnavailable, setMedicalProfileUnavailable] = useState(false)
  const [isLoadingClinics, setIsLoadingClinics] = useState(true)
  const [isLoadingDoctors, setIsLoadingDoctors] = useState(false)
  const [isLoadingDays, setIsLoadingDays] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [bookedTicket, setBookedTicket] = useState(null)
  const activeStep = !clinicId ? 1 : !doctorId ? 2 : 3
  const steps = [
    { number: '01', label: t('Cabinet'), complete: Boolean(clinicId) },
    { number: '02', label: t('Médecin'), complete: Boolean(doctorId) },
    { number: '03', label: t('Votre visite'), complete: Boolean(dayId) },
  ]

  useEffect(() => {
    let active = true
    apiRequest('auth/me/')
      .then((profile) => {
        if (active) setHasMedicalConditions(Boolean(profile.medical_conditions?.trim()))
      })
      .catch(() => {
        if (active) setMedicalProfileUnavailable(true)
      })
      .finally(() => {
        if (active) setIsLoadingMedicalProfile(false)
      })
    return () => {
      active = false
    }
  }, [])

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
          share_medical_conditions: shareMedicalConditions,
        },
      })
      setBookedTicket(ticket)
      setShareMedicalConditions(false)
    } catch (requestError) {
      setError(requestError.message || 'La réservation a échoué. Réessayez.')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (bookedTicket) {
    return (
      <section className="booking-confirmation page-enter" role="status" aria-live="polite">
        <span className="confirmation-check" aria-hidden="true">
          ✓
        </span>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal">
          {t('C’est réservé')}
        </p>
        <h3 className="mt-2 font-display text-2xl font-semibold text-ink">
          {t('Votre ticket est prêt.')}
        </h3>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          {t(
            'Vous pouvez suivre votre place dans la file et consulter sa mise à jour depuis votre espace.',
          )}
        </p>
        <div className="confirmation-details">
          <div>
            <span>Numéro de ticket</span>
            <strong>#{bookedTicket.daily_number}</strong>
          </div>
          <div>
            <span>{t('Passage estimé')}</span>
            <strong>{t(formatEstimatedTime(bookedTicket.estimated_start_at, locale))}</strong>
          </div>
          <div>
            <span>{t('Position dans la file')}</span>
            <strong>{bookedTicket.queue_position || '—'}</strong>
          </div>
        </div>
        <button
          className="button-primary mt-6 w-full"
          type="button"
          onClick={() => onBooked(bookedTicket)}
        >
          {t('Voir mon ticket')}
        </button>
        <button
          className="button-secondary mt-3 w-full"
          type="button"
          onClick={() => setBookedTicket(null)}
        >
          {t('Réserver une autre visite')}
        </button>
      </section>
    )
  }

  return (
    <form className="space-y-6" onSubmit={handleSubmit}>
      <ErrorMessage>{error}</ErrorMessage>
      <div className="booking-progress" role="list" aria-label={t('Étapes de réservation')}>
        {steps.map((step, index) => (
          <div
            className={`booking-progress-step ${activeStep === index + 1 ? 'booking-progress-active' : ''} ${step.complete ? 'booking-progress-complete' : ''}`}
            key={step.number}
            role="listitem"
            aria-current={activeStep === index + 1 ? 'step' : undefined}
          >
            <span>{step.complete ? '✓' : step.number}</span>
            <strong>{step.label}</strong>
          </div>
        ))}
      </div>

      <section className="booking-step-section" aria-labelledby="booking-clinic-heading">
        <div className="booking-step-heading">
          <span>01</span>
          <div>
            <h3 id="booking-clinic-heading">{t('Choisissez un cabinet')}</h3>
            <p>{t('Recherchez par nom, ville ou adresse.')}</p>
          </div>
        </div>
        <label className="form-label">
          {t('Rechercher un cabinet')}
          <input
            className="form-input"
            type="search"
            value={clinicSearch}
            onChange={(event) => {
              setClinicSearch(event.target.value)
              setClinicId('')
            }}
            placeholder={t('Ex. Alger, Cabinet El Amal')}
          />
        </label>
        {isLoadingClinics ? (
          <Loading label="Recherche des cabinets…" />
        ) : clinics.length === 0 ? (
          <EmptyState title="Aucun cabinet trouvé">
            {t(
              'Aucun cabinet approuvé ne correspond à cette recherche. Essayez un autre nom ou une autre ville.',
            )}
          </EmptyState>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {clinics.map((clinic) => (
              <button
                key={clinic.id}
                className={`booking-choice-card ${
                  clinicId === clinic.id.toString() ? 'booking-choice-selected' : ''
                }`}
                type="button"
                aria-pressed={clinicId === clinic.id.toString()}
                onClick={() => {
                  if (clinicId !== clinic.id.toString()) setShareMedicalConditions(false)
                  setClinicId(clinic.id.toString())
                }}
              >
                <span className="flex items-start gap-3">
                  {clinic.profile_photo_url ? (
                    <img
                      className="h-14 w-14 shrink-0 rounded-2xl object-cover"
                      src={clinic.profile_photo_url}
                      alt={`${t('Photo principale de')} ${clinic.name}`}
                    />
                  ) : (
                    <span
                      className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-mint font-display text-xl font-semibold text-teal"
                      aria-hidden="true"
                    >
                      {clinic.name.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className="block font-semibold text-ink">{clinic.name}</span>
                    <span className="mt-1 block text-sm text-slate-500">
                      {clinic.city} · {clinic.address}
                    </span>
                  </span>
                </span>
                {clinic.photos?.length > 0 && (
                  <span className="mt-3 flex items-center gap-2">
                    {clinic.photos.slice(0, 3).map((photo, index) => (
                      <img
                        className="h-9 w-12 rounded-lg object-cover"
                        key={photo.id}
                        src={photo.image_url}
                        alt={`${t('Photo')} ${index + 1} ${t('de')} ${clinic.name}`}
                      />
                    ))}
                    {clinic.photos.length > 3 && (
                      <span className="text-xs font-medium text-slate-500">
                        +{clinic.photos.length - 3}
                      </span>
                    )}
                  </span>
                )}
                {clinicId === clinic.id.toString() && (
                  <span className="booking-choice-check">Cabinet choisi ✓</span>
                )}
              </button>
            ))}
          </div>
        )}
      </section>

      {clinicId && (
        <section
          className="booking-step-section page-enter"
          aria-labelledby="booking-doctor-heading"
        >
          <div className="booking-step-heading">
            <span>02</span>
            <div>
              <h3 id="booking-doctor-heading">{t('Trouvez votre médecin')}</h3>
              <p>{t('Les médecins affichés exercent dans le cabinet sélectionné.')}</p>
            </div>
          </div>
          <label className="form-label">
            {t('Rechercher un médecin dans ce cabinet')}
            <input
              className="form-input"
              type="search"
              value={doctorSearch}
              onChange={(event) => {
                setDoctorSearch(event.target.value)
                setDoctorId('')
              }}
              placeholder={t('Nom ou spécialité')}
            />
          </label>
          {isLoadingDoctors ? (
            <Loading label="Chargement des médecins…" />
          ) : doctors.length === 0 ? (
            <EmptyState title="Aucun médecin disponible">
              {t('Aucun médecin approuvé ne correspond à votre recherche dans ce cabinet.')}
            </EmptyState>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {doctors.map((doctor) => (
                <button
                  key={doctor.doctor_id}
                  className={`booking-choice-card ${
                    doctorId === doctor.doctor_id.toString() ? 'booking-choice-selected' : ''
                  }`}
                  type="button"
                  aria-pressed={doctorId === doctor.doctor_id.toString()}
                  onClick={() => {
                    if (doctorId !== doctor.doctor_id.toString()) setShareMedicalConditions(false)
                    setDoctorId(doctor.doctor_id.toString())
                  }}
                >
                  <span className="block font-semibold text-ink">Dr. {doctor.name}</span>
                  <span className="mt-1 block text-sm text-slate-500">{doctor.specialty_name}</span>
                  {doctorId === doctor.doctor_id.toString() && (
                    <span className="booking-choice-check">{t('Médecin choisi ✓')}</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {doctorId && (
        <section
          className="booking-step-section page-enter"
          aria-labelledby="booking-visit-heading"
        >
          <div className="booking-step-heading">
            <span>03</span>
            <div>
              <h3 id="booking-visit-heading">{t('Préparez votre visite')}</h3>
              <p>{t('Choisissez une journée et le motif de votre passage.')}</p>
            </div>
          </div>
          {isLoadingDays ? (
            <Loading label="Chargement des disponibilités…" />
          ) : days.length === 0 ? (
            <EmptyState title="Aucune journée ouverte">
              {t(
                'Ce médecin n’a pas encore ouvert de file pour aujourd’hui. Vous pourrez réserver dès qu’une journée sera disponible.',
              )}
            </EmptyState>
          ) : (
            <>
              <label className="form-label">
                {t('Journée de consultation')}
                <select
                  className="form-input"
                  value={dayId}
                  onChange={(event) => {
                    if (dayId !== event.target.value) setShareMedicalConditions(false)
                    setDayId(event.target.value)
                  }}
                  required
                >
                  {days.map((day) => (
                    <option key={day.id} value={day.id}>
                      {formatDay(day.date, locale)}
                    </option>
                  ))}
                </select>
              </label>
              <fieldset className="space-y-3">
                <legend className="text-sm font-semibold text-ink">{t('Motif de visite')}</legend>
                <div className="grid gap-3 sm:grid-cols-3">
                  {visitReasons.map((visitReason) => (
                    <label
                      key={visitReason.value}
                      className={`visit-reason-card ${reason === visitReason.value ? 'visit-reason-selected' : ''}`}
                    >
                      <input
                        className="sr-only"
                        type="radio"
                        name="visit_reason"
                        value={visitReason.value}
                        checked={reason === visitReason.value}
                        onChange={() => setReason(visitReason.value)}
                      />
                      <span className="block font-semibold text-ink">{t(visitReason.label)}</span>
                      <span className="mt-1 block text-xs font-semibold text-teal">
                        {t(visitReason.duration)}
                      </span>
                      <span className="mt-2 block text-xs leading-5 text-slate-500">
                        {t(visitReason.description)}
                      </span>
                    </label>
                  ))}
                </div>
                {reason === 'URGENCE' && (
                  <p className="urgent-note">
                    {t(
                      'En cas d’urgence vitale, contactez immédiatement les services d’urgence locaux.',
                    )}
                  </p>
                )}
              </fieldset>
              {isLoadingMedicalProfile ? (
                <p className="text-sm text-slate-500" role="status">
                  {t('Vérification de vos informations médicales…')}
                </p>
              ) : hasMedicalConditions ? (
                <label className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm">
                  <input
                    className="mt-1 h-4 w-4 accent-teal"
                    type="checkbox"
                    checked={shareMedicalConditions}
                    onChange={(event) => setShareMedicalConditions(event.target.checked)}
                  />
                  <span>
                    <strong className="block text-ink">
                      {t('Partager mes conditions médicales pour ce ticket (facultatif)')}
                    </strong>
                    <span className="mt-1 block leading-5 text-slate-500">
                      {t(
                        'Seul le médecin choisi pour cette visite pourra les voir. Le partage reste désactivé si vous ne cochez pas cette case.',
                      )}
                    </span>
                  </span>
                </label>
              ) : medicalProfileUnavailable ? (
                <p
                  className="rounded-2xl bg-amber-50 p-4 text-sm leading-5 text-amber-800"
                  role="status"
                >
                  {t(
                    'Impossible de vérifier vos informations médicales. Vous pouvez réserver sans les partager ; rechargez cette page pour réessayer.',
                  )}
                </p>
              ) : (
                <p className="rounded-2xl bg-paper p-4 text-sm leading-5 text-slate-600">
                  {t('Le partage est facultatif. Ajoutez vos informations médicales dans les ')}
                  <a className="font-semibold text-teal underline" href="#/settings">
                    {t('paramètres du compte')}
                  </a>{' '}
                  {t('pour pouvoir les partager avec le médecin de ce ticket.')}
                </p>
              )}
              <button
                className="button-primary w-full"
                type="submit"
                disabled={isSubmitting || !dayId}
              >
                {t(isSubmitting ? 'Réservation…' : 'Confirmer mon ticket')}
              </button>
            </>
          )}
        </section>
      )}
    </form>
  )
}
