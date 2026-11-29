import { useTranslation } from 'react-i18next'

import { LANGUAGES, type Language } from '@/i18n'

/** The "EN | 日本語" pill in the header. The choice is saved in the browser. */
export function LanguageSwitch() {
  const { t, i18n } = useTranslation()
  const current: Language = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'

  return (
    <div
      role="group"
      aria-label={t('lang.label')}
      className="inline-flex rounded-full bg-brand-50 p-1 text-xs font-semibold"
    >
      {LANGUAGES.map((lng) => {
        const active = lng === current
        return (
          <button
            key={lng}
            type="button"
            lang={lng}
            aria-pressed={active}
            onClick={() => void i18n.changeLanguage(lng)}
            className={
              'rounded-full px-3 py-1 transition-colors ' +
              (active ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink')
            }
          >
            {t(`lang.${lng}`)}
          </button>
        )
      })}
    </div>
  )
}
