import { useState } from 'react'

import { useAuth } from '../context/AuthContext.jsx'
import { usePreferences } from '../context/PreferencesContext.jsx'
import { ErrorMessage } from './Feedback.jsx'

export default function LoginForm() {
  const { login } = useAuth()
  const { t } = usePreferences()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)
    try {
      await login(identifier.trim(), password)
    } catch (requestError) {
      setError(requestError.message || 'Connexion impossible. Réessayez.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form className="space-y-5" onSubmit={handleSubmit}>
      <ErrorMessage>{error}</ErrorMessage>
      <label className="block space-y-2 text-sm font-semibold text-ink">
        {t('Adresse e-mail ou nom d’utilisateur')}
        <input
          className="form-input"
          autoComplete="username"
          value={identifier}
          onChange={(event) => setIdentifier(event.target.value)}
          required
        />
      </label>
      <label className="block space-y-2 text-sm font-semibold text-ink">
        {t('Mot de passe')}
        <input
          className="form-input"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
      </label>
      <button className="button-primary w-full" type="submit" disabled={isSubmitting}>
        {t(isSubmitting ? 'Connexion…' : 'Se connecter')}
      </button>
      <p className="text-center text-xs leading-5 text-slate-500">
        {t('Connectez-vous avec votre e-mail ou votre nom d’utilisateur.')}
      </p>
    </form>
  )
}
