import { Check, ChevronRight, ExternalLink, X } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import { FavoriteButton } from '@/components/FavoriteButton'
import { Alert } from '@/components/form/Alert'
import { LocalizedText } from '@/components/LocalizedText'
import type { Language } from '@/i18n'
import { ApiError } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { daysUntil, formatDate, pickList, pickText } from '@/lib/format'
import { TYPE_MARK } from '@/lib/schoolDisplay'
import { ELIGIBILITY_FLAGS, type ScholarshipDetail, useScholarship } from '@/lib/scholarships'

import { AmountPeriod } from './ScholarshipResultCard'

/** One scholarship: /scholarships/sakura-foundation (same style as the design). */
export function ScholarshipDetailPage() {
  const { t } = useTranslation()
  const { scholarshipId = '' } = useParams()
  const scholarship = useScholarship(scholarshipId)

  if (scholarship.isPending) {
    return (
      <div className="container-page py-10" aria-busy="true">
        <div className="card h-80 animate-pulse" />
      </div>
    )
  }
  if (scholarship.isError) {
    const notFound = scholarship.error instanceof ApiError && scholarship.error.status === 404
    return (
      <div className="container-page py-16 text-center">
        {notFound ? (
          <h1 className="text-2xl">{t('scholarshipDetail.notFound')}</h1>
        ) : (
          <div className="mx-auto max-w-md">
            <Alert tone="error">{errorMessage(scholarship.error, t)}</Alert>
          </div>
        )}
        <Link to="/scholarships" className="btn-primary mt-8">
          {t('scholarshipDetail.backToList')}
        </Link>
      </div>
    )
  }
  return <ScholarshipView scholarship={scholarship.data} />
}

function ScholarshipView({ scholarship: s }: { scholarship: ScholarshipDetail }) {
  const { t, i18n } = useTranslation()
  const lang: Language = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  const name = pickText(s.name_ja, s.name_en, lang).text
  const description = pickText(s.description_ja, s.description_en, lang).text
  const date = (v: string | null) => (v ? formatDate(v, lang) : t('common.askSchool'))
  const closed = s.application_end !== null && daysUntil(s.application_end) < 0

  useEffect(() => {
    document.title = `${name} | NxtStep`
    return () => {
      document.title = 'NxtStep'
    }
  }, [name])

  return (
    <div className="container-page py-6 sm:py-8">
      <nav aria-label={t('schoolDetail.breadcrumb')} className="text-sm">
        <ol className="flex flex-wrap items-center gap-1.5 text-muted">
          <li>
            <Link to="/scholarships" className="font-medium text-brand-600 hover:underline">
              {t('nav.scholarships')}
            </Link>
          </li>
          <ChevronRight className="size-3.5" aria-hidden="true" />
          <li aria-current="page" className="font-medium text-ink">
            {name}
          </li>
        </ol>
      </nav>

      <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_320px]">
        <article className="card p-5 sm:p-8">
          <div className="flex items-start justify-between gap-3">
            <span className="chip bg-brand-50 text-brand-700">{t(`providerType.${s.provider_type}`)}</span>
            <FavoriteButton type="scholarship" id={s.id} name={name} />
          </div>
          <h1 className="mt-3 text-2xl sm:text-3xl">
            <LocalizedText ja={s.name_ja} en={s.name_en} />
          </h1>
          <p className="mt-1 text-muted">{pickText(s.provider_ja, s.provider_en, lang).text}</p>

          <div className="mt-6">
            <AmountPeriod scholarship={s} lang={lang} />
          </div>

          {description && <p className="mt-6 leading-relaxed">{description}</p>}

          <h2 className="mt-8 text-lg font-bold">{t('scholarshipDetail.whoCanApply')}</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {ELIGIBILITY_FLAGS.map((flag) => (
              <li key={flag} className="flex items-center gap-2">
                {s[flag] ? (
                  <Check className="size-4 text-emerald-600" aria-hidden="true" />
                ) : (
                  <X className="size-4 text-muted" aria-hidden="true" />
                )}
                <span className={s[flag] ? '' : 'text-muted'}>
                  {t(`scholarships.flag.${flag}`)}
                  <span className="sr-only">: {s[flag] ? t('common.yes') : t('common.no')}</span>
                </span>
              </li>
            ))}
            <li className="flex items-center gap-2">
              <Check className="size-4 text-emerald-600" aria-hidden="true" />
              {s.jlpt_min_level
                ? t('scholarshipDetail.jlpt', { level: s.jlpt_min_level })
                : t('scholarshipDetail.noJlpt')}
            </li>
          </ul>

          {pickList(s.tags_ja, s.tags_en, lang).length > 0 && (
            <ul className="mt-5 flex flex-wrap gap-1.5" aria-label={t('schools.tags')}>
              {pickList(s.tags_ja, s.tags_en, lang).map((tag) => (
                <li key={tag} className="chip border border-line bg-white font-medium">
                  {tag}
                </li>
              ))}
            </ul>
          )}

          <p className="mt-8 text-xs text-muted">{t('scholarshipDetail.confirm')}</p>
        </article>

        <aside className="space-y-6">
          <section aria-labelledby="sch-dates" className="rounded-card bg-navy-900 p-5 text-white">
            <h2 id="sch-dates" className="text-xs font-bold uppercase tracking-wider text-coral-500">
              {t('scholarshipDetail.application')}
            </h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-white/70">{t('scholarshipDetail.opens')}</dt>
                <dd className="font-semibold">{date(s.application_start)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-white/70">{t('schools.deadline')}</dt>
                <dd className="font-semibold">
                  {date(s.application_end)}
                  {closed && ` (${t('scholarships.closed')})`}
                </dd>
              </div>
            </dl>
            {s.url && (
              <a href={s.url} target="_blank" rel="noreferrer" className="btn-accent mt-4 w-full py-2.5">
                {t('scholarshipDetail.officialPage')} <ExternalLink className="size-4" aria-hidden="true" />
              </a>
            )}
          </section>

          {s.schools.length > 0 && (
            <section aria-labelledby="sch-schools" className="card p-5">
              <h2 id="sch-schools" className="text-base font-bold">
                {t('scholarshipDetail.forSchools')}
              </h2>
              <ul className="mt-3 space-y-2">
                {s.schools.map((school) => (
                  <li key={school.id}>
                    <Link
                      to={`/schools/${school.slug}`}
                      className="flex items-center gap-3 rounded-xl bg-page p-3 text-sm font-semibold hover:bg-brand-50"
                    >
                      <span className="grid size-8 place-items-center rounded-lg bg-white text-brand-600" aria-hidden="true">
                        {TYPE_MARK[school.type]}
                      </span>
                      <LocalizedText ja={school.name_ja} en={school.name_en} />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="sch-about" className="card p-5 text-sm">
            <h2 id="sch-about" className="text-base font-bold">
              {t('schoolDetail.aboutData')}
            </h2>
            <p className="mt-2 text-muted">{t('scholarshipDetail.aboutText')}</p>
            <p className="mt-3">
              <span className="font-semibold">{t('common.lastChecked')}:</span> {date(s.last_verified_at)}
            </p>
            {s.source_url && (
              <a
                href={s.source_url}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline"
              >
                {t('scholarshipDetail.source')} <ExternalLink className="size-3.5" aria-hidden="true" />
              </a>
            )}
          </section>
        </aside>
      </div>
    </div>
  )
}
