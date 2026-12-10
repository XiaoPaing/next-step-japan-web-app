import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Alert } from '@/components/form/Alert'
import { type AdminStats, type JobName, useAdminStats, useAdminSummary, useImportHistory } from '@/lib/admin'
import { errorMessage } from '@/lib/errors'
import { formatDate, formatNumber } from '@/lib/format'

import { AdminPage } from './AdminBits'

/** The daily jobs run once a day; no run for this long means the schedule stopped. */
const LATE_HOURS = 26

function formatDateTime(value: string, lang: 'en' | 'ja'): string {
  return new Intl.DateTimeFormat(lang === 'ja' ? 'ja-JP' : 'en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Tokyo',
  }).format(new Date(value))
}

/**
 * Admin home (HLD M9, step 3.5): what needs attention, the scheduled jobs,
 * the site's numbers, records not checked for 90+ days, and recent imports.
 */
export function AdminDashboardPage() {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  const summary = useAdminSummary()
  const stats = useAdminStats()

  const todo = [
    { to: '/admin/review', label: t('admin.dashboard.pending'), value: summary.data?.pending_proposals },
    { to: '/admin/reports', label: t('admin.dashboard.openReports'), value: summary.data?.open_reports },
    { to: '/admin/hot-topics', label: t('admin.dashboard.draftTopics'), value: summary.data?.draft_hot_topics },
    { to: '/admin/schools?status=draft', label: t('admin.dashboard.draftSchools'), value: summary.data?.draft_schools },
    { to: '/admin/scholarships?status=draft', label: t('admin.dashboard.draftScholarships'), value: summary.data?.draft_scholarships },
  ]

  return (
    <AdminPage>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl">{t('pages.admin.title')}</h1>
          <p className="mt-2 text-muted">{t('pages.admin.subtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link to="/admin/schools/new" className="btn-primary">
            {t('admin.newSchool')}
          </Link>
          <Link to="/admin/scholarships/new" className="btn-outline">
            {t('admin.newScholarship')}
          </Link>
        </div>
      </div>

      <section aria-labelledby="dash-todo" className="mt-8">
        <h2 id="dash-todo" className="text-lg">
          {t('admin.dashboard.todo')}
        </h2>
        <ul className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {todo.map((card) => (
            <li key={card.to}>
              <Link
                to={card.to}
                className={'card block h-full p-5 transition-shadow hover:shadow-md ' + (card.value ? 'ring-2 ring-coral-100' : '')}
              >
                <p className="text-sm text-muted">{card.label}</p>
                <p className="mt-2 text-4xl font-extrabold">{card.value ?? '–'}</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {stats.isError && <Alert tone="error">{errorMessage(stats.error, t)}</Alert>}
      {stats.data && (
        <>
          <div className="mt-8 grid gap-6 xl:grid-cols-2">
            <JobsCard stats={stats.data} lang={lang} loadedAt={stats.dataUpdatedAt} />
            <NumbersCard stats={stats.data} lang={lang} />
          </div>
          <div className="mt-6 grid gap-6 xl:grid-cols-[2fr_1fr]">
            <StaleCard stats={stats.data} lang={lang} />
            <ImportsCard lang={lang} />
          </div>
        </>
      )}
      {stats.isPending && <p className="mt-8 text-muted">{t('common.loading')}</p>}
    </AdminPage>
  )
}

/** loadedAt: when the numbers were loaded, to tell if a job is late. */
function JobsCard({ stats, lang, loadedAt }: { stats: AdminStats; lang: 'en' | 'ja'; loadedAt: number }) {
  const { t } = useTranslation()

  return (
    <section aria-labelledby="dash-jobs" className="card p-5 sm:p-6">
      <h2 id="dash-jobs" className="text-lg">
        {t('admin.dashboard.jobs')}
      </h2>
      <ul className="mt-3 divide-y divide-line">
        {stats.jobs.map((job) => {
          const late = job.last_run_at !== null && loadedAt - new Date(job.last_run_at).getTime() > LATE_HOURS * 3600_000
          const state = job.last_run_at === null ? 'never' : job.last_ok === false ? 'failed' : late ? 'late' : 'ok'
          const tone = {
            ok: 'bg-emerald-50 text-emerald-700',
            failed: 'bg-coral-50 text-coral-800',
            late: 'bg-amber-50 text-amber-700',
            never: 'bg-page text-muted',
          }[state]
          return (
            <li key={job.job} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">{t(`admin.dashboard.job.${job.job}`)}</p>
                <span className={`chip ${tone}`}>{t(`admin.dashboard.jobState.${state}`)}</span>
              </div>
              <p className="mt-1 text-xs text-muted">
                {job.last_run_at ? t('admin.dashboard.lastRun', { when: formatDateTime(job.last_run_at, lang) }) : t('admin.dashboard.neverRun')}
                {job.failures_7d > 0 && ` · ${t('admin.dashboard.failures', { count: job.failures_7d })}`}
              </p>
              {job.last_message && (
                <p className="mt-1 text-sm break-words" lang="en">
                  {job.last_message}
                </p>
              )}
            </li>
          )
        })}
      </ul>
      {stats.recent_failures.length > 0 && (
        <>
          <h3 className="mt-4 text-sm font-semibold">{t('admin.dashboard.recentFailures')}</h3>
          <ul className="mt-2 space-y-2 text-sm">
            {stats.recent_failures.map((failure, i) => (
              <li key={i} className="rounded-xl bg-coral-50 px-3 py-2">
                <span className="font-semibold">{t(`admin.dashboard.job.${failure.job as JobName}`)}</span>
                <span className="text-muted"> · {formatDateTime(failure.ran_at, lang)}</span>
                <p className="mt-0.5 break-words" lang="en">
                  {failure.message}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="mt-4 text-xs text-muted">{t('admin.dashboard.jobsHint')}</p>
    </section>
  )
}

function NumbersCard({ stats, lang }: { stats: AdminStats; lang: 'en' | 'ja' }) {
  const { t } = useTranslation()
  const n = (value: number) => formatNumber(value, lang)
  const rows = [
    { label: t('admin.dashboard.users'), value: n(stats.users.total), note: t('admin.dashboard.newThisWeek', { count: stats.users.new_7d }) },
    { label: t('admin.dashboard.admins'), value: n(stats.users.admins) },
    { label: t('admin.dashboard.favorites'), value: n(stats.activity.favorites) },
    { label: t('admin.dashboard.savedWords'), value: n(stats.activity.saved_words) },
    { label: t('admin.dashboard.comments'), value: n(stats.activity.comments), note: t('admin.dashboard.newThisWeek', { count: stats.activity.comments_7d }) },
    { label: t('admin.dashboard.schools'), value: n(stats.catalog.schools) },
    { label: t('admin.dashboard.majors'), value: n(stats.catalog.majors) },
    { label: t('admin.dashboard.scholarships'), value: n(stats.catalog.scholarships) },
    { label: t('admin.dashboard.events'), value: n(stats.catalog.upcoming_events) },
  ]
  return (
    <section aria-labelledby="dash-numbers" className="card p-5 sm:p-6">
      <h2 id="dash-numbers" className="text-lg">
        {t('admin.dashboard.numbers')}
      </h2>
      <dl className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3">
        {rows.map((row) => (
          <div key={row.label} className="rounded-xl bg-page p-3">
            <dt className="text-xs text-muted">{row.label}</dt>
            <dd className="mt-1 text-2xl font-extrabold">{row.value}</dd>
            {row.note && <dd className="text-xs text-muted">{row.note}</dd>}
          </div>
        ))}
      </dl>
    </section>
  )
}

function StaleCard({ stats, lang }: { stats: AdminStats; lang: 'en' | 'ja' }) {
  const { t } = useTranslation()
  const { stale } = stats
  return (
    <section aria-labelledby="dash-stale" className="card p-5 sm:p-6">
      <h2 id="dash-stale" className="text-lg">
        {t('admin.dashboard.stale', { count: stale.total })}
      </h2>
      <p className="mt-1 text-sm text-muted">{t('admin.dashboard.staleHint')}</p>
      {stale.total === 0 ? (
        <p className="mt-4 text-sm">{t('admin.dashboard.staleNone')}</p>
      ) : (
        <>
          <ul className="mt-3 flex flex-wrap gap-2 text-xs">
            {Object.entries(stale.by_kind)
              .filter(([, count]) => count > 0)
              .map(([kind, count]) => (
                <li key={kind} className="chip bg-amber-50 text-amber-700">
                  {t(`admin.dashboard.kind.${kind}`)}: {count}
                </li>
              ))}
          </ul>
          <div className="relative mt-3 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="border-b border-line text-xs text-muted">
                <tr>
                  <th className="py-2 pr-3">{t('admin.dashboard.record')}</th>
                  <th className="py-2 pr-3">{t('admin.dashboard.type')}</th>
                  <th className="py-2 pr-3">{t('common.lastChecked')}</th>
                  <th className="py-2">
                    <span className="sr-only">{t('admin.dashboard.edit')}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {stale.items.map((item) => (
                  <tr key={`${item.kind}-${item.id}`}>
                    <td className="py-2 pr-3" lang="ja">
                      {item.name}
                    </td>
                    <td className="py-2 pr-3 text-muted">{t(`admin.dashboard.kind.${item.kind}`)}</td>
                    <td className="py-2 pr-3 whitespace-nowrap">
                      {item.last_verified_at ? formatDate(item.last_verified_at, lang) : <span className="text-coral-800">{t('admin.dashboard.never')}</span>}
                    </td>
                    <td className="py-2 text-right">
                      <Link to={item.edit_path} className="font-semibold text-brand-600 hover:underline">
                        {t('admin.dashboard.edit')}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {stale.total > stale.items.length && (
            <p className="mt-2 text-xs text-muted">{t('admin.dashboard.staleMore', { shown: stale.items.length, total: stale.total })}</p>
          )}
        </>
      )}
    </section>
  )
}

function ImportsCard({ lang }: { lang: 'en' | 'ja' }) {
  const { t } = useTranslation()
  const history = useImportHistory()
  const jobs = history.data?.slice(0, 5) ?? []
  return (
    <section aria-labelledby="dash-imports" className="card p-5 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <h2 id="dash-imports" className="text-lg">
          {t('admin.dashboard.imports')}
        </h2>
        <Link to="/admin/import" className="text-sm font-semibold text-brand-600 hover:underline">
          {t('admin.dashboard.allImports')}
        </Link>
      </div>
      {history.isSuccess && jobs.length === 0 && <p className="mt-3 text-sm text-muted">{t('admin.import.noHistory')}</p>}
      <ul className="mt-3 divide-y divide-line text-sm">
        {jobs.map((job) => (
          <li key={job.id} className="py-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">{t(`admin.import.kinds.${job.target_table}`)}</span>
              <span
                className={
                  'chip ' +
                  (job.status === 'failed' || job.rows_failed > 0 ? 'bg-coral-50 text-coral-800' : job.status === 'running' ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700')
                }
              >
                {t(`admin.dashboard.importState.${job.status}`)}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-muted">
              {formatDate(job.started_at, lang)} · {t('admin.dashboard.importRows', { ok: job.rows_ok, failed: job.rows_failed })}
              {job.started_by_name && ` · ${job.started_by_name}`}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}
