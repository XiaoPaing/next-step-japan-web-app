/**
 * Language setup (react-i18next).
 *
 * All UI text lives in en.json / ja.json. In a component:
 *     const { t } = useTranslation()
 *     <h1>{t('pages.schools.title')}</h1>
 *
 * Which language is used (HLD §10): the user's choice (saved in the browser),
 * then the browser's language, then English.
 */
import i18n from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'

import en from './en.json'
import ja from './ja.json'

export const LANGUAGES = ['en', 'ja'] as const
export type Language = (typeof LANGUAGES)[number]
export const LANGUAGE_STORAGE_KEY = 'nxtstep.lang'

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: { en: { translation: en }, ja: { translation: ja } },
    supportedLngs: LANGUAGES,
    nonExplicitSupportedLngs: true, // "ja-JP" -> "ja", "en-US" -> "en"
    fallbackLng: 'en',
    interpolation: { escapeValue: false }, // React already escapes text
    detection: {
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: LANGUAGE_STORAGE_KEY,
      caches: ['localStorage'],
    },
  })

/** Keep <html lang="..."> in sync, so screen readers and fonts use the right language. */
function syncHtmlLang(lng: string) {
  document.documentElement.lang = lng.startsWith('ja') ? 'ja' : 'en'
}
syncHtmlLang(i18n.resolvedLanguage ?? 'en')
i18n.on('languageChanged', syncHtmlLang)

export function currentLanguage(): Language {
  return i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
}

export default i18n
