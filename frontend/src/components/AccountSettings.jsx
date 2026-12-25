import { useEffect, useState } from 'react'

import { apiRequest } from '../api/client.js'
import { ErrorMessage, Loading } from './Feedback.jsx'

const roleLabels = {
  PATIENT: 'Patient',
  SECRETARY: 'Secrétariat',
  DOCTOR: 'Médecin',
}

export default function AccountSettings() {
  const [profile, setProfile] = useState(null)
  const [profileForm, setProfileForm] = useState({
    first_name: '',
    last_name: '',
    email: '',
    date_of_birth: '',
    phone_number: '',
    medical_conditions: '',
  })
  const [photoFile, setPhotoFile] = useState(null)
  const [passwordForm, setPasswordForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  })
  const [isLoading, setIsLoading] = useState(true)
  const [isSavingProfile, setIsSavingProfile] = useState(false)
  const [isSavingPhoto, setIsSavingPhoto] = useState(false)
  const [isChangingPassword, setIsChangingPassword] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [profileNotice, setProfileNotice] = useState('')
  const [photoError, setPhotoError] = useState('')
  const [photoNotice, setPhotoNotice] = useState('')
  const [passwordNotice, setPasswordNotice] = useState('')

  useEffect(() => {
    let active = true
    apiRequest('auth/me/')
      .then((result) => {
        if (!active) return
        setProfile(result)
        setProfileForm({
          first_name: result.first_name || '',
          last_name: result.last_name || '',
          email: result.email || '',
          date_of_birth: result.date_of_birth || '',
          phone_number: result.phone_number || '',
          medical_conditions: result.medical_conditions || '',
        })
      })
      .catch((error) => {
        if (active) setProfileError(error.message || 'Impossible de charger votre compte.')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  async function saveProfile(event) {
    event.preventDefault()
    setProfileError('')
    setProfileNotice('')
    setIsSavingProfile(true)
    try {
      const updated = await apiRequest('auth/me/', {
        method: 'PATCH',
        body: profileForm,
      })
      setProfile(updated)
      setProfileNotice('Vos informations ont été enregistrées.')
    } catch (error) {
      setProfileError(error.message || 'La mise à jour du profil a échoué.')
    } finally {
      setIsSavingProfile(false)
    }
  }

  async function savePhoto() {
    setPhotoError('')
    setPhotoNotice('')
    if (!photoFile) {
      setPhotoError('Choisissez une image avant de continuer.')
      return
    }
    setIsSavingPhoto(true)
    try {
      const body = new FormData()
      body.append('photo', photoFile)
      const updated = await apiRequest('auth/me/photo/', { method: 'POST', body })
      setProfile(updated)
      setPhotoFile(null)
      setPhotoNotice('Votre photo de profil a été mise à jour.')
    } catch (error) {
      setPhotoError(error.message || 'Le téléversement de la photo a échoué.')
    } finally {
      setIsSavingPhoto(false)
    }
  }

  async function removePhoto() {
    setPhotoError('')
    setPhotoNotice('')
    setIsSavingPhoto(true)
    try {
      const updated = await apiRequest('auth/me/photo/', { method: 'DELETE' })
      setProfile(updated)
      setPhotoNotice('Votre photo a été supprimée.')
    } catch (error) {
      setPhotoError(error.message || 'La suppression de la photo a échoué.')
    } finally {
      setIsSavingPhoto(false)
    }
  }

  async function changePassword(event) {
    event.preventDefault()
    setPasswordError('')
    setPasswordNotice('')
    if (passwordForm.new_password !== passwordForm.confirm_password) {
      setPasswordError('La confirmation ne correspond pas au nouveau mot de passe.')
      return
    }
    setIsChangingPassword(true)
    try {
      await apiRequest('auth/password/', {
        method: 'POST',
        body: {
          current_password: passwordForm.current_password,
          new_password: passwordForm.new_password,
        },
      })
      setPasswordForm({ current_password: '', new_password: '', confirm_password: '' })
      setPasswordNotice('Votre mot de passe a été modifié.')
    } catch (error) {
      setPasswordError(error.message || 'Le changement de mot de passe a échoué.')
    } finally {
      setIsChangingPassword(false)
    }
  }

  if (isLoading) return <Loading label="Chargement de votre compte…" />

  return (
    <div className="space-y-6">
      <section className="settings-hero panel-enter rounded-3xl p-6 text-white sm:p-8">
        <div className="flex flex-wrap items-center gap-4">
          <div className="account-avatar" aria-hidden="true">
            {profile?.profile_photo_url ? (
              <img
                className="h-full w-full rounded-full object-cover"
                src={profile.profile_photo_url}
                alt=""
              />
            ) : (
              (profile?.first_name?.[0] || profile?.username?.[0] || 'M').toUpperCase()
            )}
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/65">
              Votre espace personnel
            </p>
            <h2 className="mt-1 font-display text-2xl font-semibold">
              {profile?.first_name
                ? `Bonjour ${profile.first_name}`
                : `Bonjour ${profile?.username || ''}`}
            </h2>
            <p className="mt-1 text-sm text-white/70">
              @{profile?.username} <span aria-hidden="true">·</span>{' '}
              {roleLabels[profile?.role] || 'Compte MedQueue'}
            </p>
          </div>
        </div>
        <p className="mt-5 max-w-2xl text-sm leading-6 text-white/75">
          Gardez vos coordonnées à jour et protégez votre compte. Votre rôle et votre identifiant
          restent gérés en toute sécurité.
        </p>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="surface-card panel-enter p-5 sm:p-7">
          <div className="mb-6">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal">Profil</p>
            <h3 className="mt-2 font-display text-xl font-semibold text-ink">Vos coordonnées</h3>
            <p className="mt-1 text-sm text-slate-500">
              Ces informations vous aident à garder votre compte à jour.
            </p>
          </div>
          <form className="space-y-4" onSubmit={saveProfile}>
            <ErrorMessage>{profileError}</ErrorMessage>
            {profileNotice && (
              <p className="success-message" role="status">
                {profileNotice}
              </p>
            )}
            <div className="rounded-2xl bg-paper p-4">
              <p className="text-sm font-semibold text-ink">Photo de profil</p>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                JPEG, PNG ou WebP · 5 Mo maximum · stockée sur Cloudinary.
              </p>
              <ErrorMessage>{photoError}</ErrorMessage>
              {photoNotice && (
                <p className="success-message mt-2" role="status">
                  {photoNotice}
                </p>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <input
                  className="block w-full max-w-sm text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-2 file:font-semibold file:text-ink"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => setPhotoFile(event.target.files?.[0] || null)}
                  aria-label="Choisir une photo de profil"
                />
                <button
                  className="button-secondary"
                  type="button"
                  onClick={savePhoto}
                  disabled={isSavingPhoto || !photoFile}
                >
                  {isSavingPhoto ? 'Envoi…' : 'Mettre à jour la photo'}
                </button>
                {profile?.profile_photo_url && (
                  <button
                    className="button-secondary"
                    type="button"
                    onClick={removePhoto}
                    disabled={isSavingPhoto}
                  >
                    Supprimer
                  </button>
                )}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="form-label">
                Prénom
                <input
                  className="form-input"
                  autoComplete="given-name"
                  value={profileForm.first_name}
                  onChange={(event) =>
                    setProfileForm({ ...profileForm, first_name: event.target.value })
                  }
                  maxLength={150}
                />
              </label>
              <label className="form-label">
                Nom
                <input
                  className="form-input"
                  autoComplete="family-name"
                  value={profileForm.last_name}
                  onChange={(event) =>
                    setProfileForm({ ...profileForm, last_name: event.target.value })
                  }
                  maxLength={150}
                />
              </label>
            </div>
            <label className="form-label">
              Adresse e-mail
              <input
                className="form-input"
                type="email"
                autoComplete="email"
                value={profileForm.email}
                onChange={(event) => setProfileForm({ ...profileForm, email: event.target.value })}
                maxLength={254}
              />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="form-label">
                Date de naissance
                <input
                  className="form-input"
                  type="date"
                  autoComplete="bday"
                  value={profileForm.date_of_birth}
                  onChange={(event) =>
                    setProfileForm({ ...profileForm, date_of_birth: event.target.value })
                  }
                />
              </label>
              <label className="form-label">
                Téléphone (facultatif)
                <input
                  className="form-input"
                  type="tel"
                  autoComplete="tel"
                  value={profileForm.phone_number}
                  onChange={(event) =>
                    setProfileForm({ ...profileForm, phone_number: event.target.value })
                  }
                  maxLength={32}
                />
              </label>
            </div>
            {profile?.role === 'PATIENT' && (
              <label className="form-label">
                Conditions médicales (facultatif)
                <textarea
                  className="form-input min-h-28 resize-y"
                  value={profileForm.medical_conditions}
                  onChange={(event) =>
                    setProfileForm({ ...profileForm, medical_conditions: event.target.value })
                  }
                  maxLength={5000}
                  placeholder="Ajoutez uniquement les informations que vous souhaitez conserver dans votre profil privé."
                />
                <span className="block text-xs font-normal leading-5 text-slate-500">
                  Privées par défaut. Vous choisirez séparément si elles sont partagées pour chaque
                  ticket.
                </span>
              </label>
            )}
            <label className="form-label text-slate-500">
              Nom d’utilisateur
              <input
                className="form-input bg-slate-50 text-slate-500"
                value={profile?.username || ''}
                readOnly
              />
            </label>
            <button
              className="button-primary w-full sm:w-auto"
              type="submit"
              disabled={isSavingProfile}
            >
              {isSavingProfile ? 'Enregistrement…' : 'Enregistrer les changements'}
            </button>
          </form>
        </section>

        <section className="surface-card panel-enter p-5 sm:p-7">
          <div className="mb-6">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal">Sécurité</p>
            <h3 className="mt-2 font-display text-xl font-semibold text-ink">
              Changer le mot de passe
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Choisissez un mot de passe long et difficile à deviner.
            </p>
          </div>
          <form className="space-y-4" onSubmit={changePassword}>
            <ErrorMessage>{passwordError}</ErrorMessage>
            {passwordNotice && (
              <p className="success-message" role="status">
                {passwordNotice}
              </p>
            )}
            <label className="form-label">
              Mot de passe actuel
              <input
                className="form-input"
                type="password"
                autoComplete="current-password"
                value={passwordForm.current_password}
                onChange={(event) =>
                  setPasswordForm({ ...passwordForm, current_password: event.target.value })
                }
                required
              />
            </label>
            <label className="form-label">
              Nouveau mot de passe
              <input
                className="form-input"
                type="password"
                autoComplete="new-password"
                minLength={8}
                value={passwordForm.new_password}
                onChange={(event) =>
                  setPasswordForm({ ...passwordForm, new_password: event.target.value })
                }
                required
              />
            </label>
            <label className="form-label">
              Confirmer le nouveau mot de passe
              <input
                className="form-input"
                type="password"
                autoComplete="new-password"
                minLength={8}
                value={passwordForm.confirm_password}
                onChange={(event) =>
                  setPasswordForm({ ...passwordForm, confirm_password: event.target.value })
                }
                required
              />
            </label>
            <button
              className="button-secondary w-full sm:w-auto"
              type="submit"
              disabled={isChangingPassword}
            >
              {isChangingPassword ? 'Mise à jour…' : 'Mettre à jour le mot de passe'}
            </button>
          </form>
        </section>
      </div>
    </div>
  )
}
