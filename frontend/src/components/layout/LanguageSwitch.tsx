import { useTranslation } from 'react-i18next'

import { useAuth } from '@/auth/useAuth'
import { LANGUAGES, type Language } from '@/i18n'
import { api } from '@/lib/api'
import type { User } from '@/lib/types'

/**
 * The "EN | 日本語" pill in the header. The choice is saved in the browser and,
 * when signed in, in the account too (so it follows the user to other devices).
 */
export function LanguageSwitch() {
  const { t, i18n } = useTranslation()
  const { user, setUser } = useAuth()
  const current: Language = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'

  function choose(lng: Language) {
    void i18n.changeLanguage(lng)
    if (user && user.preferred_lang !== lng) {
      // Saving is a nice extra: if it fails, the page language still changes.
      api.patch<User>('/me', { preferred_lang: lng }).then(setUser, () => undefined)
    }
  }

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
            onClick={() => choose(lng)}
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
