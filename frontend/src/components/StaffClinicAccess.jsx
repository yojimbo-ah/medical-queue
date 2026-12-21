import { useCallback, useEffect, useState } from 'react'

import { apiRequest } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { EmptyState, ErrorMessage, Loading } from './Feedback.jsx'

const statusLabels = {
  PENDING: 'En attente',
  APPROVED: 'Acceptée',
  REJECTED: 'Refusée',
}

export default function StaffClinicAccess({ role }) {
  const { accessToken } = useAuth()
  const [clinics, setClinics] = useState([])
  const [memberships, setMemberships] = useState([])
  const [membershipRequests, setMembershipRequests] = useState([])
  const [applications, setApplications] = useState([])
  const [specialties, setSpecialties] = useState([])
  const [selectedClinicId, setSelectedClinicId] = useState('')
  const [selectedSpecialtyId, setSelectedSpecialtyId] = useState('')
  const [clinicName, setClinicName] = useState('')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [requestText, setRequestText] = useState('')
  const [attachment, setAttachment] = useState(null)
  const [incomingRequests, setIncomingRequests] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [busyRequestId, setBusyRequestId] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadAccess = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      const [clinicData, membershipData, requestData, specialtyData, applicationData] =
        await Promise.all([
          apiRequest('clinics/'),
          apiRequest('clinics/mine/'),
          apiRequest('clinic-membership-requests/mine/'),
          apiRequest('specialties/'),
          role === 'DOCTOR' ? apiRequest('clinics/applications/') : Promise.resolve([]),
        ])
      setClinics(clinicData)
      setMemberships(membershipData)
      setMembershipRequests(requestData)
      setSpecialties(specialtyData)
      setApplications(applicationData)
      setSelectedSpecialtyId((current) => current || specialtyData[0]?.id?.toString() || '')
    } catch (requestError) {
      setError(requestError.message || 'Impossible de charger les accès aux cabinets.')
    } finally {
      setIsLoading(false)
    }
  }, [role])

  useEffect(() => {
    loadAccess()
  }, [loadAccess, accessToken])

  useEffect(() => {
    let active = true
    async function loadIncomingRequests() {
      const results = await Promise.allSettled(
        memberships.map(async (membership) => {
          const requests = await apiRequest(
            `clinics/${membership.clinic}/membership-requests/`,
          )
          return requests.filter((request) => request.status === 'PENDING')
        }),
      )
      if (!active) return
      setIncomingRequests(
        results.flatMap((result) => (result.status === 'fulfilled' ? result.value : [])),
      )
    }
    loadIncomingRequests()
    return () => {
      active = false
    }
  }, [memberships])

  async function submitMembershipRequest(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setIsSubmitting(true)
    try {
      const body = role === 'DOCTOR' ? { specialty: Number(selectedSpecialtyId) } : {}
      await apiRequest(`clinics/${selectedClinicId}/membership-requests/`, {
        method: 'POST',
        body,
      })
      setNotice('Votre demande d’adhésion a été envoyée au cabinet.')
      await loadAccess()
    } catch (requestError) {
      setError(requestError.message || 'Impossible d’envoyer la demande d’adhésion.')
    } finally {
      setIsSubmitting(false)
    }
  }

  async function submitClinicApplication(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setIsSubmitting(true)
    try {
      const body = new FormData()
      body.append('clinic_name', clinicName.trim())
      body.append('address', address.trim())
      body.append('city', city.trim())
      body.append('specialty', selectedSpecialtyId)
      body.append('request_text', requestText.trim())
      if (attachment) body.append('attachment', attachment)
      await apiRequest('clinics/applications/', {
        method: 'POST',
        body,
      })
      setNotice('Votre demande d’ouverture a été envoyée aux administrateurs.')
      setClinicName('')
      setAddress('')
      setCity('')
      setRequestText('')
      setAttachment(null)
      await loadAccess()
    } catch (requestError) {
      setError(requestError.message || 'Impossible d’envoyer la demande d’ouverture.')
    } finally {
      setIsSubmitting(false)
    }
  }

  async function reviewMembershipRequest(requestId, decision) {
    setBusyRequestId(requestId)
    setError('')
    setNotice('')
    try {
      await apiRequest(`clinic-membership-requests/${requestId}/review/`, {
        method: 'POST',
        body: { decision },
      })
      setNotice(decision === 'APPROVED' ? 'La demande a été acceptée.' : 'La demande a été refusée.')
      await loadAccess()
    } catch (requestError) {
      setError(requestError.message || 'Impossible de traiter cette demande.')
    } finally {
      setBusyRequestId(null)
    }
  }

  const requestableClinics = clinics.filter(
    (clinic) =>
      !memberships.some((membership) => membership.clinic === clinic.id) &&
      !membershipRequests.some(
        (request) => request.clinic === clinic.id && request.status === 'PENDING',
      ),
  )

  if (isLoading) return <Loading label="Chargement des demandes de cabinet…" />

  return (
    <section className="space-y-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-teal">Accès aux cabinets</p>
        <h2 className="mt-2 font-display text-2xl font-semibold text-ink">
          Vos demandes et affiliations
        </h2>
      </div>
      <ErrorMessage>{error}</ErrorMessage>
      {notice && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
          {notice}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h3 className="font-display text-lg font-semibold text-ink">Rejoindre un cabinet</h3>
          {requestableClinics.length === 0 ? (
            <p className="mt-3 text-sm leading-6 text-slate-500">
              Aucun cabinet approuvé à rejoindre pour le moment.
            </p>
          ) : (
            <form className="mt-4 space-y-4" onSubmit={submitMembershipRequest}>
              <label className="block space-y-2 text-sm font-semibold text-ink">
                Cabinet
                <select
                  className="form-input"
                  value={selectedClinicId}
                  onChange={(event) => setSelectedClinicId(event.target.value)}
                  required
                >
                  <option value="">Sélectionnez un cabinet</option>
                  {requestableClinics.map((clinic) => (
                    <option key={clinic.id} value={clinic.id}>{clinic.name} · {clinic.city}</option>
                  ))}
                </select>
              </label>
              {role === 'DOCTOR' && (
                <label className="block space-y-2 text-sm font-semibold text-ink">
                  Votre spécialité
                  <select
                    className="form-input"
                    value={selectedSpecialtyId}
                    onChange={(event) => setSelectedSpecialtyId(event.target.value)}
                    required
                  >
                    <option value="">Sélectionnez une spécialité</option>
                    {specialties.map((specialty) => (
                      <option key={specialty.id} value={specialty.id}>{specialty.name}</option>
                    ))}
                  </select>
                </label>
              )}
              <button className="button-primary" type="submit" disabled={isSubmitting || !selectedClinicId}>
                {isSubmitting ? 'Envoi…' : 'Envoyer la demande'}
              </button>
            </form>
          )}
        </section>

        {role === 'DOCTOR' && (
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="font-display text-lg font-semibold text-ink">Ouvrir un cabinet</h3>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              Les administrateurs examineront les informations et la justification avant approbation.
            </p>
            <form className="mt-4 space-y-4" onSubmit={submitClinicApplication}>
              <label className="block space-y-2 text-sm font-semibold text-ink">
                Nom du cabinet
                <input className="form-input" value={clinicName} onChange={(event) => setClinicName(event.target.value)} required maxLength={160} />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block space-y-2 text-sm font-semibold text-ink">
                  Adresse
                  <input className="form-input" value={address} onChange={(event) => setAddress(event.target.value)} required maxLength={255} />
                </label>
                <label className="block space-y-2 text-sm font-semibold text-ink">
                  Ville
                  <input className="form-input" value={city} onChange={(event) => setCity(event.target.value)} required maxLength={120} />
                </label>
              </div>
              <label className="block space-y-2 text-sm font-semibold text-ink">
                Spécialité
                <select className="form-input" value={selectedSpecialtyId} onChange={(event) => setSelectedSpecialtyId(event.target.value)} required>
                  <option value="">Sélectionnez une spécialité</option>
                  {specialties.map((specialty) => (
                    <option key={specialty.id} value={specialty.id}>{specialty.name}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-2 text-sm font-semibold text-ink">
                Expliquez votre demande
                <textarea className="form-input min-h-28" value={requestText} onChange={(event) => setRequestText(event.target.value)} required maxLength={5000} />
              </label>
              <label className="block space-y-2 text-sm font-semibold text-ink">
                Justificatif facultatif (PDF, PNG ou JPEG · 5 Mo maximum)
                <input
                  className="form-input"
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  onChange={(event) => setAttachment(event.target.files?.[0] || null)}
                />
                {attachment && <span className="block text-xs font-normal text-slate-500">{attachment.name}</span>}
              </label>
              <button className="button-primary" type="submit" disabled={isSubmitting || !selectedSpecialtyId}>
                {isSubmitting ? 'Envoi…' : 'Soumettre aux administrateurs'}
              </button>
            </form>
          </section>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h3 className="font-display text-lg font-semibold text-ink">Mes demandes d’adhésion</h3>
          {membershipRequests.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">Vous n’avez pas encore envoyé de demande.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {membershipRequests.map((request) => (
                <li key={request.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-paper p-4">
                  <div>
                    <p className="font-semibold text-ink">{request.clinic_name}</p>
                    <p className="mt-1 text-xs text-slate-500">{request.specialty_name || 'Secrétariat'}</p>
                    {request.decision_note && <p className="mt-1 text-xs text-slate-500">{request.decision_note}</p>}
                  </div>
                  <span className="status-pill bg-mint text-teal">{statusLabels[request.status]}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {role === 'DOCTOR' && (
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="font-display text-lg font-semibold text-ink">Mes demandes d’ouverture</h3>
            {applications.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">Aucune demande envoyée.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {applications.map((application) => (
                  <li key={application.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-paper p-4">
                    <div>
                      <p className="font-semibold text-ink">{application.clinic_name}</p>
                      <p className="mt-1 text-xs text-slate-500">{application.city} · {application.specialty_name}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {application.has_attachment ? 'Justificatif transmis' : 'Sans justificatif'}
                      </p>
                      {application.decision_note && <p className="mt-1 text-xs text-slate-500">{application.decision_note}</p>}
                    </div>
                    <span className="status-pill bg-mint text-teal">{statusLabels[application.status]}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>

      {memberships.length > 0 && (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h3 className="font-display text-lg font-semibold text-ink">Demandes à traiter</h3>
          {incomingRequests.length === 0 ? (
            <EmptyState title="Aucune demande en attente">Les nouvelles demandes d’adhésion apparaîtront ici.</EmptyState>
          ) : (
            <ul className="mt-4 space-y-3">
              {incomingRequests.map((request) => (
                <li key={request.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-paper p-4">
                  <div>
                    <p className="font-semibold text-ink">{request.username} · {request.role === 'DOCTOR' ? 'Médecin' : 'Secrétaire'}</p>
                    <p className="mt-1 text-xs text-slate-500">{request.clinic_name} · {request.specialty_name || 'Sans spécialité'}</p>
                  </div>
                  <div className="flex gap-2">
                    <button className="button-primary" type="button" disabled={busyRequestId === request.id} onClick={() => reviewMembershipRequest(request.id, 'APPROVED')}>
                      Accepter
                    </button>
                    <button className="button-secondary" type="button" disabled={busyRequestId === request.id} onClick={() => reviewMembershipRequest(request.id, 'REJECTED')}>
                      Refuser
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </section>
  )
}