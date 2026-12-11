import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  Bell,
  CalendarDays,
  Check,
  Columns2,
  ExternalLink,
  Heart,
  Search,
} from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'

import { ApiStatus } from '@/components/ApiStatus'
import { MiniCalendar, type CalendarMark } from '@/components/MiniCalendar'
import { useAuth } from '@/auth/useAuth'
import type { Language } from '@/i18n'
import { api } from '@/lib/api'
import { googleCalendarUrl } from '@/lib/calendar'
import { type SchoolCard, useMeta } from '@/lib/catalog'
import {
  daysUntil,
  eventDateParts,
  formatDate,
  formatEventTime,
  formatYen,
  japanDay,
  pickText,
} from '@/lib/format'
import { topicLevel, useHotTopics, wordOfTheDay } from '@/lib/japanese'
import { prefectureName, TYPE_MARK } from '@/lib/schoolDisplay'
import type { Page } from '@/lib/types'

const MAIN_FIELDS = ['it', 'business', 'design', 'japanese']

function useLang(): Language {
  const { i18n } = useTranslation()
  return i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
}

/** Published schools with their next deadline and open campus (for the hero and calendar). */
function useHomeSchools() {
  return useQuery({
    queryKey: ['home', 'schools'],
    queryFn: ({ signal }) => api.get<Page<SchoolCard>>('/schools?per_page=100', signal),
    staleTime: 5 * 60_000,
  })
}

/** The landing page (design p.3–4). */
export function HomePage() {
  const schools = useHomeSchools()
  const items = schools.data?.items ?? []
  return (
    <>
      <Hero schools={items} />
      <TrustStrip />
      <Features />
      <HowItWorks />
      <JapaneseTeaser />
      <CalendarTeaser schools={items} />
      <CtaBanner />
      {import.meta.env.DEV && (
        <div className="container-page pb-10">
          <ApiStatus />
        </div>
      )}
    </>
  )
}

// ---------- Hero ----------

function Hero({ schools }: { schools: SchoolCard[] }) {
  const { t } = useTranslation()
  const meta = useMeta()
  const navigate = useNavigate()
  const [type, setType] = useState('')
  const [region, setRegion] = useState('')
  const [field, setField] = useState('')

  function search(event: FormEvent) {
    event.preventDefault()
    const params = new URLSearchParams()
    if (type) params.set('type', type)
    if (region) params.set('region', region)
    if (field) params.set('field', field)
    navigate(`/schools${params.size ? `?${params}` : ''}`)
  }

  // py-1: a taller tap target on phones. The select hides its own outline, so the
  // box around it shows the focus ring instead (keyboard users must see where they are).
  const select = 'w-full bg-transparent py-1 text-sm font-semibold outline-none'
  const selectBox = 'rounded-xl bg-page px-3 py-2 focus-within:ring-2 focus-within:ring-brand-500'
  const popular = [
    { to: '/schools?field=it&prefecture=tokyo', label: t('home.popular.itTokyo') },
    { to: '/schools?no_eju=true', label: t('home.popular.noEju') },
    { to: '/schools?field=design', label: t('field.design') },
    { to: '/scholarships', label: t('nav.scholarships') },
  ]

  return (
    <section className="container-page grid items-center gap-12 py-12 sm:py-16 lg:grid-cols-[1.1fr_1fr]">
      <div>
        <p className="inline-flex items-center gap-2 rounded-full bg-coral-100 px-3 py-1 text-xs font-semibold">
          <span className="size-1.5 rounded-full bg-coral-500" aria-hidden="true" />
          {t('home.badge')}
        </p>
        <h1 className="mt-5 text-4xl leading-tight sm:text-5xl lg:text-6xl">
          {t('home.titleStart')}{' '}
          <span className="underline decoration-coral-500 decoration-4 underline-offset-8">
            {t('home.titleHighlight')}
          </span>
        </h1>
        <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">{t('home.subtitle')}</p>

        <form onSubmit={search} role="search" aria-label={t('home.search.label')} className="card mt-8 p-3">
          <div className="grid gap-2 sm:grid-cols-3">
            <label className={selectBox}>
              <span className="block text-xs text-muted">{t('home.search.type')}</span>
              <select value={type} onChange={(e) => setType(e.target.value)} className={select}>
                <option value="">{t('home.search.allTypes')}</option>
                {meta.data?.school_types.map((s) => (
                  <option key={s} value={s}>
                    {t(`schoolType.${s}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className={selectBox}>
              <span className="block text-xs text-muted">{t('schools.region')}</span>
              <select value={region} onChange={(e) => setRegion(e.target.value)} className={select}>
                <option value="">{t('home.search.anywhere')}</option>
                {meta.data?.regions.map((r) => (
                  <option key={r} value={r}>
                    {t(`region.${r}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className={selectBox}>
              <span className="block text-xs text-muted">{t('schools.field')}</span>
              <select value={field} onChange={(e) => setField(e.target.value)} className={select}>
                <option value="">{t('home.search.allFields')}</option>
                {MAIN_FIELDS.map((f) => (
                  <option key={f} value={f}>
                    {t(`field.${f}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button type="submit" className="btn-primary mt-2 px-6 py-3">
            <Search className="size-4" aria-hidden="true" /> {t('home.search.button')}
          </button>
        </form>

        <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">{t('home.popular.label')}</span>
          {popular.map((p) => (
            <Link key={p.to} to={p.to} className="rounded-full border border-line bg-white px-3 py-1 font-medium hover:border-brand-300">
              {p.label}
            </Link>
          ))}
        </div>
      </div>

      <HeroVisual schools={schools} />
    </section>
  )
}

/** The three floating cards on the right of the hero, with real data. */
function HeroVisual({ schools }: { schools: SchoolCard[] }) {
  const { t } = useTranslation()
  const lang = useLang()
  const meta = useMeta()
  const school = schools.find((s) => s.next_deadline) ?? schools[0]
  const next = [...schools]
    .filter((s) => s.next_open_campus)
    .sort((a, b) => a.next_open_campus!.localeCompare(b.next_open_campus!))[0]
  const [word] = useState(() => wordOfTheDay())

  return (
    <div className="relative mx-auto hidden w-full max-w-md pb-24 lg:block" aria-hidden="true">
      <div className="absolute -right-6 bottom-8 top-6 w-4/5 rounded-3xl bg-brand-50" />
      {school && (
        <div className="card relative p-5">
          <div className="flex items-start gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-brand-50 font-bold text-brand-600">
              {TYPE_MARK[school.type]}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">{pickText(school.name_ja, school.name_en, lang).text}</p>
              <p className="text-xs text-muted">
                {prefectureName(school.prefecture, meta.data, lang)} · {t(`ownership.${school.ownership}`)}
              </p>
            </div>
            <span className="grid size-8 place-items-center rounded-lg bg-coral-100 text-coral-800">
              <Heart className="size-4 fill-current" />
            </span>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <span className="chip bg-brand-50 text-brand-700">{t(`schoolType.${school.type}`)}</span>
            {school.jlpt_easiest && <span className="chip bg-brand-50 text-brand-700">JLPT {school.jlpt_easiest}</span>}
            {school.eju_required !== null && (
              <span className="chip bg-brand-50 text-brand-700">
                {school.eju_required ? t('schools.ejuRequired') : t('schools.noEju')}
              </span>
            )}
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
            <div className="rounded-lg bg-page p-2">
              <dt className="text-muted">{t('major.tuition')}</dt>
              <dd className="font-bold">{school.tuition_min ? formatYen(school.tuition_min, lang) : '–'}</dd>
            </div>
            <div className="rounded-lg bg-page p-2">
              <dt className="text-muted">{t('schoolDetail.majors')}</dt>
              <dd className="font-bold">{school.majors_count}</dd>
            </div>
            <div className="rounded-lg bg-page p-2">
              <dt className="text-muted">{t('schools.deadline')}</dt>
              <dd className="font-bold">{school.next_deadline ? formatDate(school.next_deadline, lang) : '–'}</dd>
            </div>
          </dl>
          {school.last_verified_at && (
            <p className="mt-3 text-xs text-muted">
              {t('common.lastChecked')}: {formatDate(school.last_verified_at, lang)} · {t('home.officialPage')} ↗
            </p>
          )}
        </div>
      )}
      {next && (
        <div className="relative -mr-4 ml-10 mt-4 flex items-center gap-3 rounded-2xl bg-navy-900 p-4 text-white shadow-lg">
          <span className="grid size-10 place-items-center rounded-xl bg-coral-500">
            <Bell className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="font-bold">{t('home.ocInDays', { count: Math.max(0, daysUntil(next.next_open_campus!)) })}</p>
            <p className="truncate text-xs text-white/70">
              {pickText(next.name_ja, next.name_en, lang).text} · {formatDate(next.next_open_campus!, lang)}
            </p>
          </div>
        </div>
      )}
      <div className="card relative mt-4 w-56 p-4">
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted">今日の単語</span>
          <span className="chip bg-coral-100">{word.level}</span>
        </div>
        <p className="mt-1">
          <span className="text-2xl font-bold" lang="ja">
            {word.word}
          </span>{' '}
          <span className="text-sm text-muted">{word.reading}</span>
        </p>
        <p className="text-xs text-muted" lang="en">
          {word.meaning}
        </p>
      </div>
    </div>
  )
}

// ---------- Trust strip, features, how it works ----------

function TrustStrip() {
  const { t } = useTranslation()
  const points = ['checked', 'lastChecked', 'bilingual', 'free'] as const
  return (
    <div className="container-page">
      <ul className="card grid gap-3 px-6 py-4 text-sm font-medium sm:grid-cols-2 lg:grid-cols-4">
        {points.map((p) => (
          <li key={p} className="flex items-center gap-2">
            <Check className="size-4 shrink-0 text-brand-600" aria-hidden="true" />
            {t(`home.trust.${p}`)}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Features() {
  const { t } = useTranslation()
  const features = [
    { key: 'search', icon: <Search className="size-5" />, tone: 'bg-brand-50 text-brand-600' },
    { key: 'compare', icon: <Columns2 className="size-5" />, tone: 'bg-brand-50 text-brand-600' },
    { key: 'dates', icon: <CalendarDays className="size-5" />, tone: 'bg-brand-50 text-brand-600' },
    { key: 'japanese', icon: <span className="text-lg font-bold">あ</span>, tone: 'bg-coral-100 text-coral-800' },
  ]
  return (
    <section className="container-page py-16" aria-labelledby="features">
      <p className="text-xs font-bold uppercase tracking-wider text-brand-600">{t('home.features.eyebrow')}</p>
      <h2 id="features" className="mt-2 max-w-xl text-3xl sm:text-4xl">
        {t('home.features.title')}
      </h2>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {features.map((f) => (
          <li key={f.key} className="card p-6">
            <span className={`grid size-11 place-items-center rounded-xl ${f.tone}`} aria-hidden="true">
              {f.icon}
            </span>
            <h3 className="mt-5 text-lg">{t(`home.features.${f.key}.title`)}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">{t(`home.features.${f.key}.text`)}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

function HowItWorks() {
  const { t } = useTranslation()
  const steps = ['find', 'compare', 'remind'] as const
  return (
    <section className="container-page pb-16" aria-labelledby="how">
      <div className="grid gap-8 rounded-3xl bg-brand-50 p-8 sm:p-10 lg:grid-cols-[1fr_1.4fr] lg:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand-600">{t('home.how.eyebrow')}</p>
          <h2 id="how" className="mt-2 text-3xl">
            {t('home.how.title')}
          </h2>
          <p className="mt-3 text-muted">{t('home.how.text')}</p>
        </div>
        <ol className="grid gap-3 sm:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s} className={`rounded-2xl p-5 ${i === 2 ? 'bg-navy-900 text-white' : 'bg-white'}`}>
              <span className={`grid size-7 place-items-center rounded-lg text-sm font-bold text-white ${i === 2 ? 'bg-coral-700' : 'bg-brand-600'}`}>
                {i + 1}
              </span>
              <h3 className="mt-3 text-lg">{t(`home.how.${s}.title`)}</h3>
              <p className={`mt-1 text-sm ${i === 2 ? 'text-white/75' : 'text-muted'}`}>{t(`home.how.${s}.text`)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

// ---------- Japanese learning ----------

function JapaneseTeaser() {
  const { t } = useTranslation()
  const [level, setLevel] = useState('N2')
  const topics = useHotTopics()
  const categories = [
    { key: 'vocab', ja: '語彙' },
    { key: 'kanji', ja: '漢字' },
    { key: 'grammar', ja: '文法' },
    { key: 'reading', ja: '読解' },
  ]

  return (
    <section className="bg-navy-900 py-16 text-white" aria-labelledby="japanese">
      <div className="container-page grid gap-10 lg:grid-cols-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-coral-500">{t('home.jp.eyebrow')}</p>
          <h2 id="japanese" className="mt-2 text-3xl sm:text-4xl">
            {t('home.jp.title')}
          </h2>
          <p className="mt-3 text-white/75">{t('home.jp.text')}</p>
          <div className="mt-6 flex gap-2" role="group" aria-label={t('schools.jlpt')}>
            {['N3', 'N2', 'N1'].map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={level === l}
                onClick={() => setLevel(l)}
                className={
                  'rounded-lg border px-4 py-2 text-sm font-bold ' +
                  (level === l ? 'border-coral-700 bg-coral-700' : 'border-white/20 hover:bg-white/10')
                }
              >
                {l}
              </button>
            ))}
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-3">
            {categories.map((c) => (
              <li key={c.key}>
                <Link
                  to={`/japanese?level=${level}&category=${c.key}`}
                  className="block rounded-xl border border-white/10 bg-white/5 p-4 transition-colors hover:bg-white/10"
                >
                  <span className="block text-xl font-bold" lang="ja">
                    {c.ja}
                  </span>
                  <span className="text-xs text-white/70">
                    {t(`home.jp.${c.key}`)} · {level}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-lg">
              {t('home.jp.hotTopics')} <span className="text-sm font-normal text-white/70">今日のトピック</span>
            </h3>
            <span className="text-xs text-white/60">{t('home.jp.newEveryMorning')}</span>
          </div>
          {topics.data && topics.data.length > 0 ? (
            <ol className="mt-4 space-y-3">
              {topics.data.map((topic) => {
                const level = topicLevel(topic)
                return (
                  <li key={topic.id} className="flex gap-3 rounded-2xl bg-white p-4 text-ink">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-coral-100 text-sm font-bold">
                      {topic.position}
                    </span>
                    <div className="min-w-0">
                      <p className="font-bold" lang="ja">
                        {topic.title_ja}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-sm text-muted" lang="ja">
                        {topic.summary_ja}
                      </p>
                      <p className="mt-1 text-xs text-muted">{t('jp.credit', { name: topic.source_name })}</p>
                      <div className="mt-2 flex gap-1.5">
                        <span className="chip bg-brand-50 text-brand-700">
                          {t('home.jp.words', { count: topic.vocab.length })}
                        </span>
                        {level && <span className="chip bg-page">{t('home.jp.level', { level })}</span>}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ol>
          ) : (
            <p className="mt-4 rounded-2xl bg-white/5 p-6 text-sm text-white/70">
              {topics.isPending ? t('common.loading') : t('home.jp.noTopics')}
            </p>
          )}
          <Link to="/japanese" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-coral-500 hover:underline">
            {t('home.jp.startStudying')} <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  )
}

// ---------- Open campus calendar ----------

function CalendarTeaser({ schools }: { schools: SchoolCard[] }) {
  const { t } = useTranslation()
  const lang = useLang()
  // This month, in Japan time. Read the clock once (not on every redraw).
  const [{ year, month }] = useState(() => {
    const now = new Date(Date.now() + 9 * 3600_000)
    return { year: now.getUTCFullYear(), month: now.getUTCMonth() }
  })

  const marks: CalendarMark[] = []
  for (const s of schools) {
    if (s.next_open_campus) marks.push({ date: japanDay(s.next_open_campus), kind: 'openCampus' })
    if (s.next_deadline) marks.push({ date: s.next_deadline, kind: 'deadline' })
  }
  const next = schools
    .filter((s) => s.next_open_campus)
    .sort((a, b) => a.next_open_campus!.localeCompare(b.next_open_campus!))[0]

  return (
    <section className="container-page grid gap-10 py-16 lg:grid-cols-2 lg:items-center" aria-labelledby="calendar">
      <MiniCalendar year={year} month={month} marks={marks} />
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-brand-600">{t('home.calendar.eyebrow')}</p>
        <h2 id="calendar" className="mt-2 text-3xl sm:text-4xl">
          {t('home.calendar.title')}
        </h2>
        <p className="mt-3 text-muted">{t('home.calendar.text')}</p>
        {next && <NextOpenCampus school={next} lang={lang} />}
        <Link to="/open-campus" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:underline">
          {t('home.calendar.open')} <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </section>
  )
}

function NextOpenCampus({ school, lang }: { school: SchoolCard; lang: Language }) {
  const { t } = useTranslation()
  const start = school.next_open_campus!
  const { month, day } = eventDateParts(start, lang)
  const name = pickText(school.name_ja, school.name_en, lang).text
  const title = t('home.calendar.eventTitle', { school: name })
  return (
    <div className="card mt-6 flex flex-wrap items-center gap-4 p-4">
      <div className="grid h-14 w-14 shrink-0 place-content-center rounded-xl bg-brand-50 text-center">
        <span className="text-[10px] font-bold leading-none text-brand-600">{month}</span>
        <span className="text-xl font-extrabold leading-tight">{day}</span>
      </div>
      {/* basis-48: on a narrow phone the button moves to its own line instead of covering the name */}
      <div className="min-w-0 flex-1 basis-48">
        <Link to={`/schools/${school.slug}`} className="font-bold hover:text-brand-600">
          {title}
        </Link>
        <p className="text-sm text-muted">{formatEventTime(start, null, lang)}</p>
      </div>
      <a href={googleCalendarUrl({ title, start })} target="_blank" rel="noreferrer" className="btn-primary w-full sm:w-auto">
        {t('home.calendar.google')} <ExternalLink className="size-4" aria-hidden="true" />
      </a>
    </div>
  )
}

// ---------- Final banner ----------

function CtaBanner() {
  const { t } = useTranslation()
  const { status } = useAuth()
  return (
    <section className="container-page pb-16" aria-labelledby="cta">
      <div className="relative overflow-hidden rounded-3xl bg-brand-600 p-8 text-white sm:p-12">
        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 id="cta" className="text-3xl sm:text-4xl">
              {t('home.cta.title')}
            </h2>
            <p className="mt-2 max-w-lg text-white/80">{t('home.cta.text')}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            {status === 'signedIn' ? (
              <Link to="/me" className="btn bg-white px-6 py-3 text-brand-700 hover:bg-brand-50">
                {t('nav.myPage')}
              </Link>
            ) : (
              <Link to="/signup" className="btn bg-white px-6 py-3 text-brand-700 hover:bg-brand-50">
                {t('auth.signUpFree')}
              </Link>
            )}
            <Link to="/japanese" className="btn border border-white/60 px-6 py-3 text-white hover:bg-white/10">
              {t('home.jp.startStudying')}
            </Link>
          </div>
        </div>
        <ArrowRight className="absolute -bottom-10 -right-6 size-56 -rotate-45 text-white/10" aria-hidden="true" />
      </div>
    </section>
  )
}
