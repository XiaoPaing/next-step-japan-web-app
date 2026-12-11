import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { CompareButton } from '@/components/CompareButton'
import { FavoriteButton } from '@/components/FavoriteButton'
import { LocalizedText } from '@/components/LocalizedText'
import type { Language } from '@/i18n'
import type { Meta, SchoolCard } from '@/lib/catalog'
import { daysUntil, formatDate, formatYen, pickText } from '@/lib/format'
import { prefectureName, TYPE_MARK } from '@/lib/schoolDisplay'

/** "Open campus soon" when the next one is within this many days. */
const SOON_DAYS = 30

/** One search result (design p.6). The whole card links to the school page. */
export function SchoolResultCard({ school, meta }: { school: SchoolCard; meta?: Meta }) {
  const { t, i18n } = useTranslation()
  const lang: Language = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  const city = pickText(school.city_ja, school.city_en, lang).text
  const place = [prefectureName(school.prefecture, meta, lang), city].filter(Boolean).join(' · ')
  const openCampusSoon =
    school.next_open_campus !== null && daysUntil(school.next_open_campus) <= SOON_DAYS

  return (
    <article className="card group relative flex gap-4 p-4 transition-shadow hover:shadow-md sm:p-5">
      <div
        // Decorative, so hidden on phones: the name, tuition and deadline need the room.
        className="hidden size-14 shrink-0 place-items-center rounded-xl bg-brand-50 text-xl font-bold text-brand-600 sm:grid"
        aria-hidden="true"
      >
        {TYPE_MARK[school.type] ?? '学'}
      </div>

      <div className="min-w-0 flex-1">
        <h2 className="text-base font-bold leading-snug sm:text-lg">
          {/* The link covers the whole card (after: inset-0), so the card is one big target. */}
          <Link
            to={`/schools/${school.slug}`}
            className="after:absolute after:inset-0 after:rounded-card hover:text-brand-600"
          >
            <LocalizedText ja={school.name_ja} en={school.name_en} />
          </Link>
        </h2>
        <p className="mt-0.5 text-sm text-muted">
          {place} · {t(`ownership.${school.ownership}`)}
        </p>

        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={t('schools.tags')}>
          <li className="chip bg-brand-50 text-brand-700">{t(`schoolType.${school.type}`)}</li>
          {school.jlpt_easiest && (
            <li className="chip bg-brand-50 text-brand-700">JLPT {school.jlpt_easiest}</li>
          )}
          {school.eju_required !== null && (
            <li className="chip bg-page text-ink">
              {school.eju_required ? t('schools.ejuRequired') : t('schools.noEju')}
            </li>
          )}
          {school.has_english_program && (
            <li className="chip bg-coral-100 text-ink">{t('schools.englishProgram')}</li>
          )}
          {openCampusSoon && (
            <li className="chip bg-coral-100 text-ink">{t('schools.openCampusSoon')}</li>
          )}
        </ul>

        <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <div className="flex flex-wrap gap-x-1.5">
            <dt className="text-muted">{t('schools.tuition')}</dt>
            <dd className="whitespace-nowrap font-semibold">
              {school.tuition_min !== null
                ? t('schools.perYear', { amount: formatYen(school.tuition_min, lang) })
                : t('common.noData')}
            </dd>
          </div>
          <div className="flex flex-wrap gap-x-1.5">
            <dt className="text-muted">{t('schools.deadline')}</dt>
            <dd className="whitespace-nowrap font-semibold">
              {school.next_deadline ? formatDate(school.next_deadline, lang) : t('common.noData')}
            </dd>
          </div>
          {school.last_verified_at && (
            <div className="flex flex-wrap gap-x-1.5 text-muted">
              <dt>{t('common.lastChecked')}</dt>
              <dd className="whitespace-nowrap">{formatDate(school.last_verified_at, lang)}</dd>
            </div>
          )}
        </dl>
      </div>

      <div className="flex shrink-0 flex-col items-end justify-between gap-3">
        <FavoriteButton type="school" id={school.id} name={pickText(school.name_ja, school.name_en, lang).text} />
        <CompareButton type="school" id={school.id} name={pickText(school.name_ja, school.name_en, lang).text} />
      </div>
    </article>
  )
}
