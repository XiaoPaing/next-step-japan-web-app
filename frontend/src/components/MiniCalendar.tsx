import { useTranslation } from 'react-i18next'

export interface CalendarMark {
  /** "2026-12-12" (a day in Japan time) */
  date: string
  kind: 'openCampus' | 'deadline'
}

/**
 * A small month calendar (design p.4): open campus days in indigo, application
 * deadlines in coral. The full calendar page comes in step 2.3.
 */
export function MiniCalendar({ year, month, marks }: { year: number; month: number; marks: CalendarMark[] }) {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage === 'ja' ? 'ja-JP' : 'en-US'
  const first = new Date(Date.UTC(year, month, 1))
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const blanks = first.getUTCDay() // 0 = Sunday
  const title = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', timeZone: 'UTC' }).format(first)
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2023, 0, 1 + i))),
  )

  const byDay = new Map<string, CalendarMark['kind']>()
  for (const mark of marks) {
    // A deadline on the same day as an open campus wins: it is the more urgent one.
    if (!byDay.has(mark.date) || mark.kind === 'deadline') byDay.set(mark.date, mark.kind)
  }

  return (
    <figure className="card p-5" aria-label={title}>
      <figcaption className="text-lg font-bold">{title}</figcaption>
      <div className="mt-4 grid grid-cols-7 gap-1.5 text-center text-sm" role="grid">
        {weekdays.map((d) => (
          <div key={d} className="pb-1 text-xs font-semibold text-muted" role="columnheader">
            {d}
          </div>
        ))}
        {Array.from({ length: blanks }, (_, i) => (
          <div key={`blank-${i}`} />
        ))}
        {Array.from({ length: daysInMonth }, (_, i) => {
          const day = i + 1
          const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
          const kind = byDay.get(iso)
          const style =
            kind === 'openCampus'
              ? 'bg-brand-600 font-bold text-white'
              : kind === 'deadline'
                ? 'bg-coral-700 font-bold text-white'
                : 'bg-page'
          return (
            <div
              key={iso}
              role="gridcell"
              aria-label={kind ? `${day} · ${t(`home.calendar.${kind}`)}` : undefined}
              className={`rounded-lg py-2 ${style}`}
            >
              {day}
            </div>
          )
        })}
      </div>
      <div className="mt-4 flex gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-brand-600" aria-hidden="true" /> {t('home.calendar.openCampus')}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-coral-700" aria-hidden="true" /> {t('home.calendar.deadline')}
        </span>
      </div>
    </figure>
  )
}
