import { usePreferences } from '../context/PreferencesContext.jsx'

export function Loading({ label = 'Chargement…' }) {
  const { t } = usePreferences()
  return (
    <div className="flex items-center gap-3 py-6 text-sm font-medium text-slate-600" role="status">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-teal border-t-transparent" />
      {t(label)}
    </div>
  )
}

export function ErrorMessage({ children }) {
  const { t } = usePreferences()
  if (!children) return null
  return (
    <div
      className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
      role="alert"
    >
      {typeof children === 'string' ? t(children) : children}
    </div>
  )
}

export function EmptyState({ title, children }) {
  const { t } = usePreferences()
  return (
    <div className="rounded-3xl border border-dashed border-slate-300 bg-white/70 px-6 py-10 text-center">
      <h3 className="font-display text-lg font-semibold text-ink">{t(title)}</h3>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">
        {typeof children === 'string' ? t(children) : children}
      </p>
    </div>
  )
}
