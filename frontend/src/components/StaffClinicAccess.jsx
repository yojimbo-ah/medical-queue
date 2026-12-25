import { useCallback, useEffect, useState } from 'react'

import { apiRequest } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { usePreferences } from '../context/PreferencesContext.jsx'
import { EmptyState, ErrorMessage, Loading } from './Feedback.jsx'

const statusLabels = {
  PENDING: 'En attente',
  APPROVED: 'Acceptée',
  REJECTED: 'Refusée',
}

export default function StaffClinicAccess({ role }) {
  const { accessToken } = useAuth()
  const { t } = usePreferences()
  const [clinics, setClinics] = useState([])
  const [memberships, setMemberships] = useState([])
  const [membershipRequests, setMembershipRequests] = useState([])
  const [applications, setApplications] = useState([])
  const [specialties, setSpecialties] = useState([])
  const [selectedClinicId, setSelectedClinicId] = useState('')
  const [imageClinicId, setImageClinicId] = useState('')
  const [selectedSpecialtyId, setSelectedSpecialtyId] = useState('')
  const [clinicName, setClinicName] = useState('')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [requestText, setRequestText] = useState('')
  const [attachment, setAttachment] = useState(null)
  const [clinicProfileFile, setClinicProfileFile] = useState(null)
  const [clinicGalleryFile, setClinicGalleryFile] = useState(null)
  const [incomingRequests, setIncomingRequests] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [busyRequestId, setBusyRequestId] = useState(null)
  const [imageBusy, setImageBusy] = useState(false)
  const [busyPhotoId, setBusyPhotoId] = useState(null)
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
      setImageClinicId((current) =>
        membershipData.some((membership) => membership.clinic.toString() === current)
          ? current
          : membershipData[0]?.clinic?.toString() || '',
      )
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
          const requests = await apiRequest(`clinics/${membership.clinic}/membership-requests/`)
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
      setNotice(
        decision === 'APPROVED' ? 'La demande a été acceptée.' : 'La demande a été refusée.',
      )
      await loadAccess()
    } catch (requestError) {
      setError(requestError.message || 'Impossible de traiter cette demande.')
    } finally {
      setBusyRequestId(null)
    }
  }

  async function saveClinicProfilePhoto(event) {
    event.preventDefault()
    const form = event.currentTarget
    if (!clinicProfileFile || !imageClinicId) return
    setError('')
    setNotice('')
    setImageBusy(true)
    try {
      const body = new FormData()
      body.append('photo', clinicProfileFile)
      await apiRequest(`clinics/${imageClinicId}/profile-photo/`, {
        method: 'POST',
        body,
      })
      setClinicProfileFile(null)
      setNotice('La photo principale du cabinet a été mise à jour.')
      await loadAccess()
      form.reset()
    } catch (requestError) {
      setError(requestError.message || 'Impossible de mettre à jour la photo du cabinet.')
    } finally {
      setImageBusy(false)
    }
  }

  async function removeClinicProfilePhoto() {
    if (!imageClinicId) return
    setError('')
    setNotice('')
    setImageBusy(true)
    try {
      await apiRequest(`clinics/${imageClinicId}/profile-photo/`, { method: 'DELETE' })
      setNotice('La photo principale du cabinet a été supprimée.')
      await loadAccess()
    } catch (requestError) {
      setError(requestError.message || 'Impossible de supprimer la photo du cabinet.')
    } finally {
      setImageBusy(false)
    }
  }

  async function addClinicGalleryPhoto(event) {
    event.preventDefault()
    const form = event.currentTarget
    if (!clinicGalleryFile || !imageClinicId) return
    setError('')
    setNotice('')
    setImageBusy(true)
    try {
      const body = new FormData()
      body.append('photo', clinicGalleryFile)
      await apiRequest(`clinics/${imageClinicId}/photos/`, {
        method: 'POST',
        body,
      })
      setClinicGalleryFile(null)
      setNotice('La photo a été ajoutée à la galerie du cabinet.')
      await loadAccess()
      form.reset()
    } catch (requestError) {
      setError(requestError.message || 'Impossible d’ajouter cette photo à la galerie.')
    } finally {
      setImageBusy(false)
    }
  }

  async function removeClinicGalleryPhoto(photoId) {
    if (!imageClinicId) return
    setError('')
    setNotice('')
    setBusyPhotoId(photoId)
    try {
      await apiRequest(`clinics/${imageClinicId}/photos/${photoId}/`, { method: 'DELETE' })
      setNotice('La photo a été supprimée de la galerie.')
      await loadAccess()
    } catch (requestError) {
      setError(requestError.message || 'Impossible de supprimer cette photo.')
    } finally {
      setBusyPhotoId(null)
    }
  }

  const requestableClinics = clinics.filter(
    (clinic) =>
      !memberships.some((membership) => membership.clinic === clinic.id) &&
      !membershipRequests.some(
        (request) => request.clinic === clinic.id && request.status === 'PENDING',
      ),
  )
  const selectedImageClinic = clinics.find((clinic) => clinic.id.toString() === imageClinicId)

  if (isLoading) return <Loading label="Chargement des demandes de cabinet…" />

  return (
    <section className="space-y-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-teal">
          {t('Accès aux cabinets')}
        </p>
        <h2 className="mt-2 font-display text-2xl font-semibold text-ink">
          {t('Vos demandes et affiliations')}
        </h2>
      </div>
      <ErrorMessage>{error}</ErrorMessage>
      {notice && (
        <div
          className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          role="status"
        >
          {t(notice)}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h3 className="font-display text-lg font-semibold text-ink">
            {t('Rejoindre un cabinet')}
          </h3>
          {requestableClinics.length === 0 ? (
            <p className="mt-3 text-sm leading-6 text-slate-500">
              {t('Aucun cabinet approuvé à rejoindre pour le moment.')}
            </p>
          ) : (
            <form className="mt-4 space-y-4" onSubmit={submitMembershipRequest}>
              <label className="block space-y-2 text-sm font-semibold text-ink">
                {t('Cabinet')}
                <select
                  className="form-input"
                  value={selectedClinicId}
                  onChange={(event) => setSelectedClinicId(event.target.value)}
                  required
                >
                  <option value="">{t('Sélectionnez un cabinet')}</option>
                  {requestableClinics.map((clinic) => (
                    <option key={clinic.id} value={clinic.id}>
                      {clinic.name} · {clinic.city}
                    </option>
                  ))}
                </select>
              </label>
              {role === 'DOCTOR' && (
                <label className="block space-y-2 text-sm font-semibold text-ink">
                  {t('Votre spécialité')}
                  <select
                    className="form-input"
                    value={selectedSpecialtyId}
                    onChange={(event) => setSelectedSpecialtyId(event.target.value)}
                    required
                  >
                    <option value="">{t('Sélectionnez une spécialité')}</option>
                    {specialties.map((specialty) => (
                      <option key={specialty.id} value={specialty.id}>
                        {specialty.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button
                className="button-primary"
                type="submit"
                disabled={isSubmitting || !selectedClinicId}
              >
                {t(isSubmitting ? 'Envoi…' : 'Envoyer la demande')}
              </button>
            </form>
          )}
        </section>

        {role === 'DOCTOR' && (
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="font-display text-lg font-semibold text-ink">
              {t('Ouvrir un cabinet')}
            </h3>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              {t(
                'Les administrateurs examineront les informations et la justification avant approbation.',
              )}
            </p>
            <form className="mt-4 space-y-4" onSubmit={submitClinicApplication}>
              <label className="block space-y-2 text-sm font-semibold text-ink">
                {t('Nom du cabinet')}
                <input
                  className="form-input"
                  value={clinicName}
                  onChange={(event) => setClinicName(event.target.value)}
                  required
                  maxLength={160}
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block space-y-2 text-sm font-semibold text-ink">
                  {t('Adresse')}
                  <input
                    className="form-input"
                    value={address}
                    onChange={(event) => setAddress(event.target.value)}
                    required
                    maxLength={255}
                  />
                </label>
                <label className="block space-y-2 text-sm font-semibold text-ink">
                  {t('Ville')}
                  <input
                    className="form-input"
                    value={city}
                    onChange={(event) => setCity(event.target.value)}
                    required
                    maxLength={120}
                  />
                </label>
              </div>
              <label className="block space-y-2 text-sm font-semibold text-ink">
                {t('Spécialité')}
                <select
                  className="form-input"
                  value={selectedSpecialtyId}
                  onChange={(event) => setSelectedSpecialtyId(event.target.value)}
                  required
                >
                  <option value="">{t('Sélectionnez une spécialité')}</option>
                  {specialties.map((specialty) => (
                    <option key={specialty.id} value={specialty.id}>
                      {specialty.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-2 text-sm font-semibold text-ink">
                {t('Expliquez votre demande')}
                <textarea
                  className="form-input min-h-28"
                  value={requestText}
                  onChange={(event) => setRequestText(event.target.value)}
                  required
                  maxLength={5000}
                />
              </label>
              <label className="block space-y-2 text-sm font-semibold text-ink">
                {t('Justificatif facultatif (PDF, PNG ou JPEG · 5 Mo maximum)')}
                <input
                  className="form-input"
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  onChange={(event) => setAttachment(event.target.files?.[0] || null)}
                />
                {attachment && (
                  <span className="block text-xs font-normal text-slate-500">
                    {attachment.name}
                  </span>
                )}
              </label>
              <button
                className="button-primary"
                type="submit"
                disabled={isSubmitting || !selectedSpecialtyId}
              >
                {t(isSubmitting ? 'Envoi…' : 'Soumettre aux administrateurs')}
              </button>
            </form>
          </section>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h3 className="font-display text-lg font-semibold text-ink">
            {t('Mes demandes d’adhésion')}
          </h3>
          {membershipRequests.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">
              {t('Vous n’avez pas encore envoyé de demande.')}
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {membershipRequests.map((request) => (
                <li
                  key={request.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-paper p-4"
                >
                  <div>
                    <p className="font-semibold text-ink">{request.clinic_name}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {request.specialty_name || t('Secrétariat')}
                    </p>
                    {request.decision_note && (
                      <p className="mt-1 text-xs text-slate-500">{request.decision_note}</p>
                    )}
                  </div>
                  <span className="status-pill bg-mint text-teal">
                    {t(statusLabels[request.status])}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {role === 'DOCTOR' && (
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="font-display text-lg font-semibold text-ink">
              {t('Mes demandes d’ouverture')}
            </h3>
            {applications.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">{t('Aucune demande envoyée.')}</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {applications.map((application) => (
                  <li
                    key={application.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-paper p-4"
                  >
                    <div>
                      <p className="font-semibold text-ink">{application.clinic_name}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {application.city} · {application.specialty_name}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {t(
                          application.has_attachment
                            ? 'Justificatif transmis'
                            : 'Sans justificatif',
                        )}
                      </p>
                      {application.decision_note && (
                        <p className="mt-1 text-xs text-slate-500">{application.decision_note}</p>
                      )}
                    </div>
                    <span className="status-pill bg-mint text-teal">
                      {t(statusLabels[application.status])}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>

      {memberships.length > 0 && (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div>
            <h3 className="font-display text-lg font-semibold text-ink">
              {t('Photos du cabinet')}
            </h3>
            <p className="mt-1 text-sm leading-6 text-slate-500">
              {t(
                'Choisissez une image principale et ajoutez jusqu’à 8 photos visibles par les patients. JPEG, PNG ou WebP · 5 Mo maximum par image.',
              )}
            </p>
          </div>
          <label className="form-label mt-4 max-w-xl">
            {t('Cabinet à gérer')}
            <select
              className="form-input"
              value={imageClinicId}
              onChange={(event) => setImageClinicId(event.target.value)}
            >
              {memberships.map((membership) => (
                <option key={membership.clinic} value={membership.clinic}>
                  {membership.clinic_name} · {membership.city}
                </option>
              ))}
            </select>
          </label>

          {selectedImageClinic && (
            <div className="mt-5 grid gap-5 lg:grid-cols-2">
              <div className="rounded-2xl bg-paper p-4 sm:p-5">
                <h4 className="font-semibold text-ink">{t('Photo de profil du cabinet')}</h4>
                {selectedImageClinic.profile_photo_url ? (
                  <img
                    className="mt-3 h-40 w-full rounded-2xl object-cover"
                    src={selectedImageClinic.profile_photo_url}
                    alt={`${t('Photo principale de')} ${selectedImageClinic.name}`}
                  />
                ) : (
                  <p className="mt-3 rounded-xl bg-white px-4 py-6 text-sm text-slate-500">
                    {t('Aucune photo principale pour le moment.')}
                  </p>
                )}
                <form className="mt-4 space-y-3" onSubmit={saveClinicProfilePhoto}>
                  <label className="form-label">
                    {selectedImageClinic.profile_photo_url
                      ? t('Remplacer la photo')
                      : t('Ajouter une photo')}
                    <input
                      className="form-input"
                      type="file"
                      accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                      onChange={(event) => setClinicProfileFile(event.target.files?.[0] || null)}
                      required
                    />
                  </label>
                  <button
                    className="button-primary"
                    type="submit"
                    disabled={imageBusy || !clinicProfileFile}
                  >
                    {t(imageBusy ? 'Envoi…' : 'Enregistrer la photo principale')}
                  </button>
                </form>
                {selectedImageClinic.profile_photo_url && (
                  <button
                    className="button-secondary mt-3"
                    type="button"
                    disabled={imageBusy}
                    onClick={removeClinicProfilePhoto}
                  >
                    {t('Supprimer la photo principale')}
                  </button>
                )}
              </div>

              <div className="rounded-2xl bg-paper p-4 sm:p-5">
                <div className="flex items-center justify-between gap-3">
                  <h4 className="font-semibold text-ink">{t('Galerie du cabinet')}</h4>
                  <span className="text-xs font-semibold text-slate-500">
                    {selectedImageClinic.photos.length}/8
                  </span>
                </div>
                {selectedImageClinic.photos.length > 0 ? (
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {selectedImageClinic.photos.map((photo, index) => (
                      <div className="relative" key={photo.id}>
                        <img
                          className="h-28 w-full rounded-xl object-cover"
                          src={photo.image_url}
                          alt={`${t('Photo')} ${index + 1} ${t('de')} ${selectedImageClinic.name}`}
                        />
                        <button
                          className="absolute right-2 top-2 rounded-full bg-white/95 px-2 py-1 text-xs font-semibold text-ink shadow"
                          type="button"
                          aria-label={`${t('Supprimer la photo')} ${index + 1} ${t('de')} ${selectedImageClinic.name}`}
                          disabled={busyPhotoId === photo.id}
                          onClick={() => removeClinicGalleryPhoto(photo.id)}
                        >
                          {busyPhotoId === photo.id ? '…' : t('Retirer')}
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 rounded-xl bg-white px-4 py-6 text-sm text-slate-500">
                    {t('La galerie est vide. Ajoutez quelques photos de votre cabinet.')}
                  </p>
                )}
                <form className="mt-4 space-y-3" onSubmit={addClinicGalleryPhoto}>
                  <label className="form-label">
                    {t('Ajouter une photo à la galerie')}
                    <input
                      className="form-input"
                      type="file"
                      accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                      onChange={(event) => setClinicGalleryFile(event.target.files?.[0] || null)}
                      disabled={selectedImageClinic.photos.length >= 8}
                      required
                    />
                  </label>
                  <button
                    className="button-primary"
                    type="submit"
                    disabled={
                      imageBusy || !clinicGalleryFile || selectedImageClinic.photos.length >= 8
                    }
                  >
                    {t(imageBusy ? 'Envoi…' : 'Ajouter à la galerie')}
                  </button>
                </form>
              </div>
            </div>
          )}
        </section>
      )}

      {memberships.length > 0 && (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h3 className="font-display text-lg font-semibold text-ink">{t('Demandes à traiter')}</h3>
          {incomingRequests.length === 0 ? (
            <EmptyState title="Aucune demande en attente">
              {t('Les nouvelles demandes d’adhésion apparaîtront ici.')}
            </EmptyState>
          ) : (
            <ul className="mt-4 space-y-3">
              {incomingRequests.map((request) => (
                <li
                  key={request.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-paper p-4"
                >
                  <div>
                    <p className="font-semibold text-ink">
                      {request.username} · {t(request.role === 'DOCTOR' ? 'Médecin' : 'Secrétaire')}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {request.clinic_name} · {request.specialty_name || t('Sans spécialité')}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      className="button-primary"
                      type="button"
                      disabled={busyRequestId === request.id}
                      onClick={() => reviewMembershipRequest(request.id, 'APPROVED')}
                    >
                      {t('Accepter')}
                    </button>
                    <button
                      className="button-secondary"
                      type="button"
                      disabled={busyRequestId === request.id}
                      onClick={() => reviewMembershipRequest(request.id, 'REJECTED')}
                    >
                      {t('Refuser')}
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
