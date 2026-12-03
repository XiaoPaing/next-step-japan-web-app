import { ChevronLeft, ChevronRight, Copy, Download, Heart, Link2, RefreshCw } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'

import { useAuth } from '@/auth/useAuth'
import { Alert } from '@/components/form/Alert'
import { LocalizedText } from '@/components/LocalizedText'
import type { Language } from '@/i18n'
import { googleCalendarUrl } from '@/lib/calendar'
import { errorMessage } from '@/lib/errors'
import {
  type CalendarDeadline,
  type CalendarEvent,
  deadlineIcsUrl,
  eventIcsUrl,
  feedUrl,
  useCalendar,
  useFeedToken,
  useResetFeed,
} from '@/lib/events'
import { formatEventTime, japanDay, pickText } from '@/lib/format'

type Item = { kind: 'openCampus'; event: CalendarEvent } | { kind: 'deadline'; deadline: CalendarDeadline }

function useLang(): Language {
  const { i18n } = useTranslation()
  return i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
}

/** Today in Japan, "2026-12-02" */
function todayJapan(): string {
  return new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)
}

const pad = (n: number) => String(n).padStart(2, '0')

/** "2026-12" -> first day, last day, number of days, weekday of the 1st */
function monthInfo(month: string) {
  const [year, m] = month.split('-').map(Number)
  const days = new Date(Date.UTC(year, m, 0)).getUTCDate()
  return {
    year,
    month: m,
    days,
    from: `${month}-01`,
    to: `${month}-${pad(days)}`,
    blanks: new Date(Date.UTC(year, m - 1, 1)).getUTCDay(),
  }
}

function shiftMonth(month: string, by: number): string {
  const [year, m] = month.split('-').map(Number)
  const d = new Date(Date.UTC(year, m - 1 + by, 1))
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`
}

/** "2026-12-12" -> "December 12, 2026" / "2026年12月12日（土）" */
function longDay(day: string, lang: Language): string {
  return new Intl.DateTimeFormat(lang === 'ja' ? 'ja-JP' : 'en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: lang === 'ja' ? 'short' : undefined,
    timeZone: 'UTC',
  }).format(new Date(`${day}T00:00:00Z`))
}

/** The open campus calendar (design p.11). */
export function OpenCampusPage() {
  const { t } = useTranslation()
  const lang = useLang()
  const { status } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()

  const today = todayJapan()
  const month = /^\d{4}-\d{2}$/.test(params.get('month') ?? '') ? params.get('month')! : today.slice(0, 7)
  const view = params.get('view') === 'list' ? 'list' : 'month'
  const mine = params.get('mine') === '1' && status === 'signedIn'
  const info = monthInfo(month)
  const calendar = useCalendar(info.from, info.to, mine)

  // Items per day, open campus first
  const byDay = new Map<string, Item[]>()
  for (const event of calendar.data?.events ?? []) {
    const day = japanDay(event.start_at)
    byDay.set(day, [...(byDay.get(day) ?? []), { kind: 'openCampus', event }])
  }
  for (const deadline of calendar.data?.deadlines ?? []) {
    byDay.set(deadline.date, [...(byDay.get(deadline.date) ?? []), { kind: 'deadline', deadline }])
  }
  const daysWithItems = [...byDay.keys()].sort()

  const fromUrl = params.get('day')
  const selected =
    fromUrl?.startsWith(month) ? fromUrl : today.startsWith(month) ? today : (daysWithItems[0] ?? info.from)

  function update(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key)
      else next.set(key, value)
    }
    setParams(next, { replace: true })
  }

  function toggleMine() {
    if (status !== 'signedIn') {
      navigate(`/signin?next=${encodeURIComponent(`${location.pathname}?${new URLSearchParams({ ...Object.fromEntries(params), mine: '1' })}`)}`)
      return
    }
    update({ mine: mine ? null : '1' })
  }

  const monthTitle = new Intl.DateTimeFormat(lang === 'ja' ? 'ja-JP' : 'en-US', { year: 'numeric', month: 'long', timeZone: 'UTC' }).format(
    new Date(`${info.from}T00:00:00Z`),
  )

  return (
    <div className="container-page py-8 lg:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl sm:text-4xl">{t('pages.openCampus.title')}</h1>
          <p className="mt-1 text-muted">{t('pages.openCampus.subtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            aria-pressed={mine}
            onClick={toggleMine}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold ${mine ? 'border-coral-500 bg-coral-100 text-ink' : 'border-line bg-white text-muted hover:text-ink'}`}
          >
            <Heart className={`size-4 ${mine ? 'fill-coral-500 text-coral-500' : ''}`} aria-hidden="true" />
            {t('calendar.mine')}
          </button>
          <div className="flex rounded-xl border border-line bg-white p-1" role="tablist" aria-label={t('calendar.view')}>
            {(['month', 'list'] as const).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={view === key}
                onClick={() => update({ view: key === 'month' ? null : 'list' })}
                className={`rounded-lg px-4 py-1.5 text-sm font-semibold ${view === key ? 'bg-brand-600 text-white' : 'text-muted hover:text-ink'}`}
              >
                {t(`calendar.${key}`)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <section className="card p-4 sm:p-6" aria-labelledby="month-title" aria-busy={calendar.isFetching}>
          <div className="flex items-center justify-between">
            <h2 id="month-title" className="text-xl">
              {monthTitle}
            </h2>
            <div className="flex gap-1">
              <button type="button" onClick={() => update({ month: shiftMonth(month, -1), day: null })} aria-label={t('calendar.previous')} className="grid size-9 place-items-center rounded-lg border border-line hover:bg-page">
                <ChevronLeft className="size-4" aria-hidden="true" />
              </button>
              <button type="button" onClick={() => update({ month: shiftMonth(month, 1), day: null })} aria-label={t('calendar.next')} className="grid size-9 place-items-center rounded-lg border border-line hover:bg-page">
                <ChevronRight className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {calendar.isError && (
            <div className="mt-4">
              <Alert tone="error">{errorMessage(calendar.error, t)}</Alert>
            </div>
          )}

          {view === 'month' ? (
            <MonthGrid month={month} byDay={byDay} selected={selected} today={today} onSelect={(day) => update({ day })} />
          ) : daysWithItems.length === 0 ? (
            <p className="py-12 text-center text-muted">{calendar.isPending ? t('common.loading') : t(mine ? 'calendar.noneMine' : 'calendar.none')}</p>
          ) : (
            <div className="mt-4 space-y-6">
              {daysWithItems.map((day) => (
                <section key={day} aria-labelledby={`day-${day}`}>
                  <h3 id={`day-${day}`} className="text-sm font-bold text-muted">
                    {longDay(day, lang)}
                  </h3>
                  <ul className="mt-2 space-y-3">
                    {byDay.get(day)!.map((item) => (
                      <ItemCard key={`${item.kind}-${item.kind === 'openCampus' ? item.event.id : item.deadline.id}`} item={item} />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-4 text-xs text-muted">
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-brand-600" aria-hidden="true" /> {t('home.calendar.openCampus')}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-coral-500" aria-hidden="true" /> {t('home.calendar.deadline')}
            </span>
            {view === 'month' && (
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm border-2 border-ink" aria-hidden="true" /> {t('calendar.selectedDay')}
              </span>
            )}
          </div>
        </section>

        <div className="space-y-6">
          {view === 'month' && (
            <section className="card p-5" aria-labelledby="selected-day">
              <h2 id="selected-day" className="text-xs font-bold uppercase tracking-wider text-brand-600">
                {longDay(selected, lang)}
              </h2>
              {(byDay.get(selected) ?? []).length === 0 ? (
                <p className="mt-3 text-sm text-muted">{t('calendar.nothingThisDay')}</p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {byDay.get(selected)!.map((item) => (
                    <ItemCard key={`${item.kind}-${item.kind === 'openCampus' ? item.event.id : item.deadline.id}`} item={item} compact />
                  ))}
                </ul>
              )}
            </section>
          )}
          <SubscribeCard />
        </div>
      </div>
    </div>
  )
}

function MonthGrid({
  month,
  byDay,
  selected,
  today,
  onSelect,
}: {
  month: string
  byDay: Map<string, Item[]>
  selected: string
  today: string
  onSelect: (day: string) => void
}) {
  const { t } = useTranslation()
  const lang = useLang()
  const info = monthInfo(month)
  const locale = lang === 'ja' ? 'ja-JP' : 'en-US'
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2023, 0, 1 + i))),
  )

  return (
    <div className="mt-4 grid grid-cols-7 gap-1 sm:gap-1.5">
      {weekdays.map((d) => (
        <div key={d} className="pb-1 text-center text-xs font-semibold text-muted" aria-hidden="true">
          {d}
        </div>
      ))}
      {Array.from({ length: info.blanks }, (_, i) => (
        <div key={`blank-${i}`} />
      ))}
      {Array.from({ length: info.days }, (_, i) => {
        const day = `${month}-${pad(i + 1)}`
        const items = byDay.get(day) ?? []
        const isSelected = day === selected
        return (
          <button
            key={day}
            type="button"
            onClick={() => onSelect(day)}
            aria-pressed={isSelected}
            aria-label={`${longDay(day, lang)}${items.length ? ` · ${t('calendar.items', { count: items.length })}` : ''}`}
            className={
              'flex min-h-16 flex-col items-stretch gap-1 rounded-lg border p-1 text-left sm:min-h-24 sm:p-1.5 ' +
              (isSelected ? 'border-2 border-ink' : 'border-line hover:border-brand-300') +
              (day === today ? ' bg-brand-50' : ' bg-white')
            }
          >
            <span className={`text-xs font-semibold sm:text-sm ${day === today ? 'text-brand-700' : ''}`}>{i + 1}</span>
            {items.slice(0, 2).map((item) => (
              <span
                key={`${item.kind}-${item.kind === 'openCampus' ? item.event.id : item.deadline.id}`}
                aria-hidden="true"
                className={`hidden truncate rounded px-1 py-0.5 text-[11px] font-semibold text-white sm:block ${item.kind === 'openCampus' ? 'bg-brand-600' : 'bg-coral-500'}`}
              >
                {item.kind === 'openCampus'
                  ? `${pickText(item.event.school.name_ja, item.event.school.name_en, lang).text} ${item.event.is_online ? t('calendar.onlineOc') : t('calendar.oc')}`
                  : t('calendar.deadlineShort')}
              </span>
            ))}
            {items.length > 0 && (
              <span aria-hidden="true" className="flex gap-0.5 sm:hidden">
                {items.slice(0, 3).map((item, n) => (
                  <span key={n} className={`size-1.5 rounded-full ${item.kind === 'openCampus' ? 'bg-brand-600' : 'bg-coral-500'}`} />
                ))}
              </span>
            )}
            {items.length > 2 && (
              <span aria-hidden="true" className="hidden text-[11px] text-muted sm:block">
                {t('calendar.more', { count: items.length - 2 })}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

/** One event or deadline, with "Add to Google Calendar", ".ics" and "View school". */
function ItemCard({ item, compact = false }: { item: Item; compact?: boolean }) {
  const { t } = useTranslation()
  const lang = useLang()

  let title: string
  let sub: ReactNode
  let google: string
  let ics: string
  let link: string
  if (item.kind === 'openCampus') {
    const e = item.event
    const school = pickText(e.school.name_ja, e.school.name_en, lang).text
    const place = e.is_online ? t('event.online') : pickText(e.place_ja, e.place_en, lang).text
    title = pickText(e.title_ja, e.title_en, lang).text
    sub = (
      <>
        {school} · {formatEventTime(e.start_at, e.end_at, lang)}
        {e.is_online ? ` · ${place}` : place && <> · <LocalizedText ja={e.place_ja} en={e.place_en} /></>}
      </>
    )
    google = googleCalendarUrl({
      title: `${school}: ${title}`,
      start: e.start_at,
      end: e.end_at,
      location: place,
      details: e.reservation_url ?? e.school.website ?? '',
    })
    ics = eventIcsUrl(e.id, lang)
    link = `/schools/${e.school.slug}`
  } else {
    const d = item.deadline
    const school = pickText(d.school.name_ja, d.school.name_en, lang).text
    title = `${school} · ${pickText(d.major.name_ja, d.major.name_en, lang).text}`
    sub = d.name_ja || d.name_en ? <LocalizedText ja={d.name_ja} en={d.name_en} /> : t('home.calendar.deadline')
    google = googleCalendarUrl({ title: `${t('home.calendar.deadline')}: ${title}`, start: d.date, allDay: true, details: d.source_url ?? '' })
    ics = deadlineIcsUrl(d.id, lang)
    link = `/schools/${d.school.slug}?major=${d.major.id}`
  }

  return (
    <li className={compact ? '' : 'rounded-xl border border-line p-4'}>
      <span className={`chip ${item.kind === 'openCampus' ? 'bg-brand-50 text-brand-700' : 'bg-coral-100 text-ink'}`}>
        {t(item.kind === 'openCampus' ? 'home.calendar.openCampus' : 'home.calendar.deadline')}
      </span>
      <p className="mt-2 font-bold leading-snug">{title}</p>
      <p className="mt-0.5 text-sm text-muted">{sub}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <a href={google} target="_blank" rel="noreferrer" className="btn-primary px-3 py-1.5 text-sm" aria-label={`${t('event.addToGoogle')}: ${title}`}>
          {t('event.addToGoogle')}
        </a>
        <a href={ics} download className="btn-outline px-3 py-1.5 text-sm" aria-label={`${t('calendar.ics')}: ${title}`}>
          <Download className="size-4" aria-hidden="true" /> .ics
        </a>
        <Link to={link} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:underline">
          {t('calendar.viewSchool')} <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </li>
  )
}

/** "Subscribe to my calendar": one personal link that always shows my favorites. */
function SubscribeCard() {
  const { t } = useTranslation()
  const { status } = useAuth()
  const feed = useFeedToken()
  const reset = useResetFeed()
  const [copied, setCopied] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const url = feed.data ? feedUrl(feed.data.token) : ''

  async function copy() {
    await navigator.clipboard.writeText(url)
    setCopied(true)
  }

  return (
    <section className="card p-5" aria-labelledby="subscribe">
      <h2 id="subscribe" className="flex items-center gap-2 text-base font-bold">
        <Link2 className="size-4 text-brand-600" aria-hidden="true" /> {t('calendar.subscribe.title')}
      </h2>
      <p className="mt-1 text-sm text-muted">{t('calendar.subscribe.text')}</p>
      {status !== 'signedIn' ? (
        <Link to="/signin?next=%2Fopen-campus" className="btn-outline mt-4 w-full">
          {t('calendar.subscribe.signIn')}
        </Link>
      ) : feed.isError ? (
        <div className="mt-3">
          <Alert tone="error">{errorMessage(feed.error, t)}</Alert>
        </div>
      ) : (
        <>
          <div className="mt-4 flex gap-2">
            <input readOnly value={url} aria-label={t('calendar.subscribe.link')} onFocus={(e) => e.target.select()} className="min-w-0 flex-1 rounded-xl border border-line bg-page px-3 py-2 text-xs" />
            <button type="button" onClick={copy} disabled={!url} className="btn-primary shrink-0 px-3">
              <Copy className="size-4" aria-hidden="true" /> {copied ? t('calendar.subscribe.copied') : t('calendar.subscribe.copy')}
            </button>
          </div>
          <p className="mt-2 text-xs text-muted">{t('calendar.subscribe.secret')}</p>
          {confirmReset ? (
            <div className="mt-3 rounded-xl bg-page p-3 text-sm">
              <p>{t('calendar.subscribe.resetConfirm')}</p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  className="btn-primary px-3 py-1.5 text-sm"
                  onClick={() => reset.mutate(undefined, { onSuccess: () => { setConfirmReset(false); setCopied(false) } })}
                >
                  {t('calendar.subscribe.resetYes')}
                </button>
                <button type="button" className="btn-outline px-3 py-1.5 text-sm" onClick={() => setConfirmReset(false)}>
                  {t('calendar.subscribe.cancel')}
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmReset(true)} className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-ink">
              <RefreshCw className="size-3.5" aria-hidden="true" /> {t('calendar.subscribe.reset')}
            </button>
          )}
        </>
      )}
    </section>
  )
}
