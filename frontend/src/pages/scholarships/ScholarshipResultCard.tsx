import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { FavoriteButton } from '@/components/FavoriteButton'
import { LocalizedText } from '@/components/LocalizedText'
import type { Language } from '@/i18n'
import { daysUntil, formatDate, pickList, pickText } from '@/lib/format'
import { scholarshipAmount } from '@/lib/schoolDisplay'
import type { ScholarshipCard } from '@/lib/scholarships'

/** Amount / Period boxes, shared with the detail page. */
export function AmountPeriod({ scholarship, lang }: { scholarship: ScholarshipCard; lang: Language }) {
  const { t } = useTranslation()
  const amount = scholarshipAmount(scholarship, t, lang)
  const period = pickText(scholarship.period_ja, scholarship.period_en, lang).text
  return (
    <dl className="grid grid-cols-2 gap-2">
      <div className="rounded-xl bg-page p-3">
        <dt className="text-xs text-muted">{t('scholarships.amount')}</dt>
        <dd className="mt-0.5 font-bold">{amount || t('common.askSchool')}</dd>
      </div>
      <div className="rounded-xl bg-page p-3">
        <dt className="text-xs text-muted">{t('scholarships.period')}</dt>
        <dd className="mt-0.5 font-bold">{period || t('common.askSchool')}</dd>
      </div>
    </dl>
  )
}

/** One scholarship card (design p.10). */
export function ScholarshipResultCard({ scholarship }: { scholarship: ScholarshipCard }) {
  const { t, i18n } = useTranslation()
  const lang: Language = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  const deadline = scholarship.application_end
  const closed = deadline !== null && daysUntil(deadline) < 0

  return (
    <article className="card flex h-full flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <span className="chip w-fit bg-brand-50 text-brand-700">
          {t(`providerType.${scholarship.provider_type}`)}
        </span>
        <FavoriteButton
          type="scholarship"
          id={scholarship.id}
          name={pickText(scholarship.name_ja, scholarship.name_en, lang).text}
          size="sm"
        />
      </div>
      <h2 className="mt-3 text-lg font-bold leading-snug">
        <Link to={`/scholarships/${scholarship.slug}`} className="hover:text-brand-600">
          <LocalizedText ja={scholarship.name_ja} en={scholarship.name_en} />
        </Link>
      </h2>
      <p className="mt-0.5 text-sm text-muted">
        {pickText(scholarship.provider_ja, scholarship.provider_en, lang).text}
      </p>

      <div className="mt-4">
        <AmountPeriod scholarship={scholarship} lang={lang} />
      </div>

      {pickList(scholarship.tags_ja, scholarship.tags_en, lang).length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={t('schools.tags')}>
          {pickList(scholarship.tags_ja, scholarship.tags_en, lang).map((tag) => (
            <li key={tag} className="chip border border-line bg-white font-medium text-ink">
              {tag}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-auto flex items-center justify-between border-t border-line pt-4 text-sm">
        <p>
          <span className="font-semibold">{t('schools.deadline')}</span>{' '}
          {deadline ? (
            <span className={`chip ml-1 ${closed ? 'bg-page text-muted' : 'bg-coral-100 text-ink'}`}>
              {closed ? t('scholarships.closed') : formatDate(deadline, lang)}
            </span>
          ) : (
            <span className="text-muted">{t('common.askSchool')}</span>
          )}
        </p>
        <Link
          to={`/scholarships/${scholarship.slug}`}
          className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline"
          aria-label={t('scholarships.detailsFor', {
            name: pickText(scholarship.name_ja, scholarship.name_en, lang).text,
          })}
        >
          {t('scholarships.details')} <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </article>
  )
}
