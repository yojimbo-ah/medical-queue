import { usePreferences } from '../context/PreferencesContext.jsx'

export default function PreferencesControls() {
  const { language, setLanguage, theme, setTheme, t } = usePreferences()

  return (
    <div className="preference-controls" role="group" aria-label={t('Préférences')}>
      <div className="preference-select">
        <span>{t('Langue')}</span>
        <div
          className="preference-switch"
          role="group"
          aria-label={t('Langue')}
          data-active={language}
        >
          <span className="preference-slider" aria-hidden="true" />
          <button
            className="preference-option"
            type="button"
            data-value="fr"
            data-testid="language-fr"
            aria-label={t('Français')}
            aria-pressed={language === 'fr'}
            onClick={() => setLanguage('fr')}
          >
            FR
          </button>
          <button
            className="preference-option"
            type="button"
            data-value="en"
            data-testid="language-en"
            aria-label="English"
            aria-pressed={language === 'en'}
            onClick={() => setLanguage('en')}
          >
            EN
          </button>
        </div>
      </div>
      <div className="preference-select">
        <span>{t('Thème')}</span>
        <div className="preference-switch" role="group" aria-label={t('Thème')} data-active={theme}>
          <span className="preference-slider" aria-hidden="true" />
          <button
            className="preference-option"
            type="button"
            data-value="light"
            data-testid="theme-light"
            aria-label={t('Clair')}
            aria-pressed={theme === 'light'}
            onClick={() => setTheme('light')}
          >
            {t('Clair')}
          </button>
          <button
            className="preference-option"
            type="button"
            data-value="dark"
            data-testid="theme-dark"
            aria-label={t('Sombre')}
            aria-pressed={theme === 'dark'}
            onClick={() => setTheme('dark')}
          >
            {t('Sombre')}
          </button>
        </div>
      </div>
    </div>
  )
}
