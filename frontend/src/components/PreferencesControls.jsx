import { usePreferences } from '../context/PreferencesContext.jsx'

export default function PreferencesControls() {
  const { language, setLanguage, theme, setTheme, t } = usePreferences()

  return (
    <div className="preference-controls" aria-label={t('Préférences')}>
      <label className="preference-select">
        <span>{t('Langue')}</span>
        <select
          data-testid="language-select"
          value={language}
          onChange={(event) => setLanguage(event.target.value)}
        >
          <option value="fr">{t('Français')}</option>
          <option value="en">English</option>
        </select>
      </label>
      <label className="preference-select">
        <span>{t('Thème')}</span>
        <select
          data-testid="theme-select"
          value={theme}
          onChange={(event) => setTheme(event.target.value)}
        >
          <option value="light">{t('Clair')}</option>
          <option value="dark">{t('Sombre')}</option>
        </select>
      </label>
    </div>
  )
}
