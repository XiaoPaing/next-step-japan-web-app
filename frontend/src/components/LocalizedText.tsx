import { useTranslation } from 'react-i18next'

import { pickText } from '@/lib/format'

/**
 * Shows a database text in the current language. In English, when only the
 * Japanese text exists, it shows the Japanese with a small "JA only" label (HLD §10).
 */
export function LocalizedText({ ja, en }: { ja: string | null | undefined; en: string | null | undefined }) {
  const { t, i18n } = useTranslation()
  const { text, jaOnly } = pickText(ja, en, i18n.resolvedLanguage === 'ja' ? 'ja' : 'en')

  return (
    <>
      <span lang={jaOnly ? 'ja' : undefined}>{text}</span>
      {jaOnly && (
        <span className="chip ml-2 bg-page align-middle text-[10px] font-semibold text-muted">
          {t('common.jaOnly')}
        </span>
      )}
    </>
  )
}
