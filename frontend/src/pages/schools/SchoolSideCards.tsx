import { ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { eventIcsUrl } from '@/lib/events'
import { FavoriteButton } from '@/components/FavoriteButton'
import { LocalizedText } from '@/components/LocalizedText'
import type { Language } from '@/i18n'
import { googleCalendarUrl } from '@/lib/calendar'
import type { OpenCampusEvent, SchoolDetail, ScholarshipSummary } from '@/lib/catalog'
import { eventDateParts, formatDate, formatEventTime, pickText } from '@/lib/format'
import { scholarshipAmount } from '@/lib/schoolDisplay'

function useLang(): Language {
  const { i18n } = useTranslation()
  return i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
}

/** Navy "NEXT OPEN CAMPUS" card (design p.7). */
export function NextOpenCampusCard({ event, school }: { event: OpenCampusEvent; school: SchoolDetail }) {
  const { t } = useTranslation()
  const lang = useLang()
  const { month, day } = eventDateParts(event.start_at, lang)
  const title = pickText(event.title_ja, event.title_en, lang).text
  const schoolName = pickText(school.name_ja, school.name_en, lang).text
  const place = event.is_online
    ? t('event.online')
    : pickText(event.place_ja, event.place_en, lang).text

  const calendarLink = googleCalendarUrl({
    title: `${schoolName}: ${title}`,
    start: event.start_at,
    end: event.end_at,
    location: place,
    details: event.reservation_url ?? school.website ?? '',
  })

  return (
    <section aria-labelledby="next-oc" className="rounded-card bg-navy-900 p-5 text-white">
      <h2 id="next-oc" className="text-xs font-bold uppercase tracking-wider text-coral-500">
        {t('event.nextOpenCampus')}
      </h2>
      <div className="mt-3 flex gap-3">
        <div className="grid h-14 w-14 shrink-0 place-content-center rounded-xl bg-white text-center text-navy-900">
          <span className="text-[10px] font-bold leading-none text-brand-600">{month}</span>
          <span className="text-xl font-extrabold leading-tight">{day}</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-bold leading-snug">{title}</p>
          <p className="mt-1 text-sm text-white/70">
            {formatEventTime(event.start_at, event.end_at, lang)}
            {place && ` · ${place}`}
          </p>
        </div>
        <FavoriteButton type="event" id={event.id} name={title} size="sm" />
      </div>
      <div className="mt-4 flex gap-2">
        <a href={calendarLink} target="_blank" rel="noreferrer" className="btn-accent flex-1 py-2.5">
          {t('event.addToGoogle')}
        </a>
        <a
          href={eventIcsUrl(event.id, lang)}
          download
          aria-label={`${t('calendar.ics')}: ${title}`}
          className="btn border border-white/40 px-3 py-2.5 text-white hover:bg-white/10"
        >
          .ics
        </a>
      </div>
      {event.reservation_url && (
        <a
          href={event.reservation_url}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex items-center gap-1 text-sm font-semibold hover:underline"
        >
          {t('event.reserve')} <ExternalLink className="size-3.5" aria-hidden="true" />
        </a>
      )}
    </section>
  )
}

/** "Scholarships here" card with a link to the full list. */
export function ScholarshipsHereCard({
  scholarships,
  schoolId,
}: {
  scholarships: ScholarshipSummary[]
  schoolId: number
}) {
  const { t } = useTranslation()
  const lang = useLang()

  return (
    <section aria-labelledby="sch-here" className="card p-5">
      <div className="flex items-center justify-between">
        <h2 id="sch-here" className="text-base font-bold">
          {t('schoolDetail.scholarshipsHere')}
        </h2>
        <Link to={`/scholarships?school=${schoolId}`} className="text-sm font-semibold text-brand-600 hover:underline">
          {t('schoolDetail.seeAll')}
        </Link>
      </div>
      <ul className="mt-3 space-y-2">
        {scholarships.map((s) => {
          const period = pickText(s.period_ja, s.period_en, lang).text
          return (
            <li key={s.id}>
              <Link
                to={`/scholarships/${s.slug}`}
                className="block rounded-xl bg-page p-3 transition-colors hover:bg-brand-50"
              >
                <p className="text-sm font-semibold">
                  <LocalizedText ja={s.name_ja} en={s.name_en} />
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  {[scholarshipAmount(s, t, lang), period].filter(Boolean).join(' · ')}
                </p>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** "About this data": who checked it, when, and where it came from (HLD §8). */
export function AboutDataCard({ school }: { school: SchoolDetail }) {
  const { t } = useTranslation()
  const lang = useLang()
  const official = school.intl_student_page ?? school.source_url ?? school.website

  return (
    <section aria-labelledby="about-data" className="card p-5 text-sm">
      <h2 id="about-data" className="text-base font-bold">
        {t('schoolDetail.aboutData')}
      </h2>
      <p className="mt-2 text-muted">{t('schoolDetail.aboutDataText')}</p>
      <p className="mt-3">
        <span className="font-semibold">{t('common.lastChecked')}:</span>{' '}
        {school.last_verified_at ? formatDate(school.last_verified_at, lang) : t('common.noData')}
      </p>
      {official && (
        <a
          href={official}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline"
        >
          {t('schoolDetail.officialAdmissionsPage')}
          <ExternalLink className="size-3.5" aria-hidden="true" />
        </a>
      )}
    </section>
  )
}
