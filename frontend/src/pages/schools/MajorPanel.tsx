import { useTranslation } from 'react-i18next'

import { CompareButton } from '@/components/CompareButton'
import { FavoriteButton } from '@/components/FavoriteButton'
import { LocalizedText } from '@/components/LocalizedText'
import type { Language } from '@/i18n'
import type { Admission, MajorDetail } from '@/lib/catalog'
import { daysUntil, formatDate, formatNumber, formatYen, pickText } from '@/lib/format'

/** The application deadline has passed (the deadline day itself still counts as open). */
function isClosed(route: Admission): boolean {
  return route.application_end !== null && daysUntil(route.application_end) < 0
}

/** One number box: "Capacity / 120" (design p.7). */
function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-page p-3 sm:p-4">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 text-lg font-bold sm:text-xl">{value}</dd>
    </div>
  )
}

/** The "MAJOR DETAIL" card: fees, capacity and every admission route. */
export function MajorPanel({ major, loading }: { major: MajorDetail; loading: boolean }) {
  const { t, i18n } = useTranslation()
  const lang: Language = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  const noData = t('common.noData')
  const faculty = pickText(major.faculty_ja, major.faculty_en, lang).text
  const years = [...new Set(major.admissions.map((a) => a.year))].sort().reverse()

  const subtitle = [
    faculty,
    major.degree && t(`degree.${major.degree}`),
    major.duration_years && t('major.years', { count: major.duration_years }),
    years.length > 0 && t('major.admissionYear', { year: years.join(', ') }),
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <section
      aria-labelledby="major-heading"
      aria-busy={loading}
      className={`card p-5 transition-opacity sm:p-6 ${loading ? 'opacity-60' : ''}`}
    >
      <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
        {t('major.detail')}
      </p>
      <div className="mt-1 flex items-start justify-between gap-3">
        <h2 id="major-heading" className="text-2xl">
          <LocalizedText ja={major.name_ja} en={major.name_en} />
        </h2>
        <div className="flex items-start gap-2">
          <CompareButton
            type="major"
            id={major.id}
            name={pickText(major.name_ja, major.name_en, lang).text}
            text={t('compare.thisMajor')}
          />
          <FavoriteButton type="major" id={major.id} name={pickText(major.name_ja, major.name_en, lang).text} size="sm" />
        </div>
      </div>
      {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}

      <dl className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t('major.capacity')} value={major.capacity !== null ? formatNumber(major.capacity, lang) : noData} />
        <Stat
          label={t('major.intlQuota')}
          value={major.intl_quota !== null ? t('major.seats', { count: major.intl_quota }) : noData}
        />
        <Stat
          label={t('major.tuition')}
          value={major.tuition_yearly !== null ? formatYen(major.tuition_yearly, lang) : noData}
        />
        <Stat
          label={t('major.entranceFee')}
          value={major.entrance_fee !== null ? formatYen(major.entrance_fee, lang) : noData}
        />
      </dl>

      {major.eju_required && (
        <p className="mt-4">
          <span className="chip bg-brand-50 text-brand-700">{t('major.ejuNeeded')}</span>
        </p>
      )}

      {major.admissions.length === 0 ? (
        <p className="mt-6 rounded-xl bg-page p-4 text-sm text-muted">{t('major.noAdmissions')}</p>
      ) : (
        // Open rounds first, then closed ones (each group keeps the API's order)
        [...major.admissions.filter((r) => !isClosed(r)), ...major.admissions.filter(isClosed)].map((route) => (
          <AdmissionRoute
            key={route.id}
            route={route}
            ejuRequired={major.eju_required}
            lang={lang}
            showName={major.admissions.length > 1}
          />
        ))
      )}

      <p className="mt-5 text-xs text-muted">{t('major.confirmGuide')}</p>
    </section>
  )
}

/** Exam types + the dates table for one admission route. */
function AdmissionRoute({
  route,
  ejuRequired,
  lang,
  showName,
}: {
  route: Admission
  /** Ticked on the major or school: counts for every route */
  ejuRequired: boolean
  lang: Language
  showName: boolean
}) {
  const { t } = useTranslation()
  const noData = t('common.noData')
  const date = (value: string | null) => (value ? formatDate(value, lang) : noData)
  const name = pickText(route.name_ja, route.name_en, lang).text
  const closed = isClosed(route)

  const rows: [string, React.ReactNode][] = [
    [
      t('major.ejuSubjects'),
      route.eju_required || ejuRequired
        ? route.eju_subjects.length > 0
          ? route.eju_subjects.map((code) => t(`ejuSubject.${code}`)).join(', ')
          : t('major.ejuRequired')
        : t('major.ejuNotRequired'),
    ],
    [
      t('major.jlptRequired'),
      route.jlpt_min_level ? t('major.jlptOrAbove', { level: route.jlpt_min_level }) : t('major.notRequired'),
    ],
    [
      t('major.applicationPeriod'),
      <>
        {date(route.application_start)} –{' '}
        {/* An open deadline is highlighted, like the design; a passed one is grey */}
        {closed ? (
          <span className="text-muted">
            {date(route.application_end)} ({t('major.closed')})
          </span>
        ) : (
          <mark className="rounded bg-coral-100 px-1.5 py-0.5 text-ink">
            {date(route.application_end)}
          </mark>
        )}
      </>,
    ],
    [t('major.examDate'), date(route.exam_date)],
    [t('major.resultDate'), date(route.result_date)],
  ]

  return (
    <div className="mt-6">
      <h3 className="flex flex-wrap items-center gap-2 text-base font-bold">
        {showName && name ? `${name} (${route.year})` : t('major.examTypes')}
        {closed && (
          <span className="chip bg-page text-sm font-semibold text-muted">{t('major.closed')}</span>
        )}
      </h3>
      <ul className="mt-2 flex flex-wrap gap-2" aria-label={t('major.examTypes')}>
        {route.exam_types.map((type) => (
          <li key={type} className="chip bg-brand-50 px-3 py-1 text-sm text-brand-700">
            {t(`examType.${type}`)}
          </li>
        ))}
      </ul>
      <table className="mt-3 w-full overflow-hidden rounded-xl border border-line text-sm">
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label} className="border-b border-line last:border-0">
              <th scope="row" className="w-2/5 bg-white px-4 py-3 text-left font-normal text-muted">
                {label}
              </th>
              <td className="px-4 py-3 font-semibold">{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
