import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

/** Date of the latest change. Update it (and tell users) when the policy changes. */
const UPDATED = '2026-12-08'

const SECTIONS = ['collect', 'use', 'visible', 'cookies', 'services', 'keep', 'choices', 'security', 'contact'] as const

/** Outside services, in the "services" section. Names stay as they are (lang="en"). */
const SERVICES = [
  { name: 'Neon', key: 'neon', url: 'https://neon.com/privacy-policy' },
  { name: 'Render', key: 'render', url: 'https://render.com/privacy' },
  { name: 'Vercel', key: 'vercel', url: 'https://vercel.com/legal/privacy-policy' },
  { name: 'Brevo', key: 'brevo', url: 'https://www.brevo.com/legal/privacypolicy/' },
  { name: 'GitHub', key: 'github', url: 'https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement' },
  { name: 'Google Gemini', key: 'gemini', url: 'https://policies.google.com/privacy' },
] as const

function feedbackUrl(): string {
  return import.meta.env.VITE_FEEDBACK_URL ?? ''
}

/**
 * Privacy policy (HLD §10, Final step). It describes what the code really does:
 * keep it in step when features change (data stored, cookies, outside services).
 */
export function PrivacyPage() {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  const updated = new Intl.DateTimeFormat(lang === 'ja' ? 'ja-JP' : 'en-US', { dateStyle: 'long', timeZone: 'Asia/Tokyo' }).format(
    new Date(`${UPDATED}T00:00:00+09:00`),
  )
  const list = (key: string) => t(key, { returnObjects: true }) as string[]

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl">{t('privacy.title')}</h1>
      <p className="mt-2 text-sm text-muted">{t('privacy.updated', { date: updated })}</p>
      <p className="mt-6 leading-relaxed">{t('privacy.intro')}</p>

      <nav aria-label={t('privacy.contents')} className="card mt-6 p-5">
        <p className="text-sm font-semibold">{t('privacy.contents')}</p>
        <ol className="mt-2 grid list-decimal gap-1 pl-5 text-sm sm:grid-cols-2">
          {SECTIONS.map((key) => (
            <li key={key}>
              <a href={`#${key}`} className="text-brand-600 hover:underline">
                {t(`privacy.${key}.title`)}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      {SECTIONS.map((key, index) => (
        <section key={key} id={key} aria-labelledby={`${key}-title`} className="mt-10 scroll-mt-24">
          <h2 id={`${key}-title`} className="text-xl">
            {index + 1}. {t(`privacy.${key}.title`)}
          </h2>
          {i18n.exists(`privacy.${key}.text`) && <p className="mt-3 leading-relaxed text-muted">{t(`privacy.${key}.text`)}</p>}

          {key === 'services' ? (
            <ul className="mt-3 space-y-3">
              {SERVICES.map((service) => (
                <li key={service.key} className="rounded-xl border border-line p-4">
                  <a href={service.url} target="_blank" rel="noreferrer" className="font-semibold text-brand-600 hover:underline" lang="en">
                    {service.name}
                  </a>
                  <p className="mt-1 text-sm">{t(`privacy.services.${service.key}`)}</p>
                </li>
              ))}
            </ul>
          ) : (
            i18n.exists(`privacy.${key}.items`) && (
              <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed">
                {list(`privacy.${key}.items`).map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )
          )}

          {key === 'choices' && (
            <p className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm font-semibold">
              <Link to="/me/account" className="text-brand-600 hover:underline">
                {t('privacy.links.account')}
              </Link>
              <Link to="/me/reminders" className="text-brand-600 hover:underline">
                {t('privacy.links.reminders')}
              </Link>
            </p>
          )}
          {key === 'contact' && feedbackUrl() && (
            <p className="mt-4 text-sm font-semibold">
              <a href={feedbackUrl()} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline">
                {t('privacy.links.feedback')}
              </a>
            </p>
          )}
        </section>
      ))}
    </div>
  )
}
