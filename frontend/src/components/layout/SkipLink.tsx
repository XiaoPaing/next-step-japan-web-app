import { useTranslation } from 'react-i18next'

/**
 * "Skip to main content": the first thing the Tab key reaches. Hidden until it has
 * focus, then it appears at the top left. Keyboard and screen-reader users can jump
 * past the menu on every page (WCAG 2.4.1). The page's <main> needs id="main".
 */
export function SkipLink() {
  const { t } = useTranslation()
  return (
    <a
      href="#main"
      // not-sr-only resets the padding to 0, so the focus padding is set again after it.
      className="sr-only rounded-lg bg-brand-600 font-semibold text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2"
    >
      {t('common.skipToContent')}
    </a>
  )
}
