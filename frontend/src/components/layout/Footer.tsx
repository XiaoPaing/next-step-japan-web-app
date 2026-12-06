import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { MAIN_NAV } from './nav'
import { Logo } from './Logo'

/**
 * The feedback form (e.g. a Google Form) for user tests (step 2.6).
 * Set VITE_FEEDBACK_URL on Vercel; without it the link is hidden.
 */
function feedbackUrl(): string {
  return import.meta.env.VITE_FEEDBACK_URL ?? ''
}

/** Bottom of every public page (design p.2). */
export function Footer() {
  const { t } = useTranslation()
  const feedback = feedbackUrl()

  return (
    <footer className="border-t border-line bg-white">
      <div className="container-page py-10">
        <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm">
            <Logo />
            <p className="mt-3 text-sm leading-relaxed text-muted">{t('footer.disclaimer')}</p>
          </div>
          <nav aria-label={t('nav.footer')}>
            <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium">
              {MAIN_NAV.map((item) => (
                <li key={item.to}>
                  <Link to={item.to} className="hover:text-brand-600">
                    {t(item.labelKey)}
                  </Link>
                </li>
              ))}
              <li>
                <Link to="/about" className="hover:text-brand-600">
                  {t('nav.about')}
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-brand-600">
                  {t('nav.privacy')}
                </Link>
              </li>
              {feedback && (
                <li>
                  <a
                    href={feedback}
                    target="_blank"
                    rel="noreferrer"
                    className="text-brand-600 hover:text-brand-700"
                  >
                    {t('nav.feedback')}
                  </a>
                </li>
              )}
            </ul>
          </nav>
        </div>
        <p className="mt-8 border-t border-line pt-6 text-sm text-muted">
          {t('footer.copyright', { year: 2027 })}
        </p>
      </div>
    </footer>
  )
}
