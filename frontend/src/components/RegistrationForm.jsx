import { useState } from 'react'

import { useAuth } from '../context/AuthContext.jsx'
import { usePreferences } from '../context/PreferencesContext.jsx'
import { ErrorMessage } from './Feedback.jsx'

export default function RegistrationForm() {
  const { register } = useAuth()
  const { t } = usePreferences()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    if (password !== confirmPassword) {
      setError(t('Les deux mots de passe ne correspondent pas.'))
      return
    }

    setIsSubmitting(true)
    try {
      await register({ email: email.trim(), password })
    } catch (requestError) {
      setError(requestError.message || 'La création du compte a échoué. Réessayez.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form className="space-y-5" onSubmit={handleSubmit}>
      <ErrorMessage>{error}</ErrorMessage>
      <label className="form-label">
        {t('Adresse e-mail')}
        <input
          className="form-input"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder={t('vous@exemple.com')}
          required
        />
      </label>
      <label className="form-label">
        {t('Mot de passe')}
        <input
          className="form-input"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          minLength={8}
          required
        />
        <span className="block text-xs font-normal leading-5 text-slate-500">
          {t('Choisissez un mot de passe solide d’au moins 8 caractères.')}
        </span>
      </label>
      <label className="form-label">
        {t('Confirmer le mot de passe')}
        <input
          className="form-input"
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          minLength={8}
          required
        />
      </label>
      <button className="button-primary w-full" type="submit" disabled={isSubmitting}>
        {t(isSubmitting ? 'Création du compte…' : 'Créer mon compte patient')}
      </button>
      <p className="text-center text-xs leading-5 text-slate-500">
        {t('Votre compte patient est créé directement, sans demande au cabinet.')}
      </p>
    </form>
  )
}
