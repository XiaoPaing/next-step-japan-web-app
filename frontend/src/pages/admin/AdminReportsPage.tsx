import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ExternalLink } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Alert } from '@/components/form/Alert'
import { type ModerationAction, type ReportedComment, useAdminReports } from '@/lib/admin'
import { api } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { formatDate } from '@/lib/format'

import { AdminPage } from './AdminBits'

/**
 * Admin → Reports (HLD F6 step 3). Each reported comment is shown once, with all
 * reasons. One decision (hide / delete / dismiss) closes all its open reports.
 */
export function AdminReportsPage() {
  const { t } = useTranslation()
  const [status, setStatus] = useState<'open' | 'resolved'>('open')
  const reports = useAdminReports(status)

  return (
    <AdminPage>
      <h1 className="text-3xl">{t('admin.nav.reports')}</h1>
      <p className="mt-2 max-w-3xl text-muted">{t('admin.reports.intro')}</p>

      <div className="mt-6 flex gap-2" role="group" aria-label={t('admin.reports.show')}>
        {(['open', 'resolved'] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={status === value}
            onClick={() => setStatus(value)}
            className={status === value ? 'btn-primary' : 'btn-outline'}
          >
            {t(`admin.reports.${value}`)}
          </button>
        ))}
      </div>

      <div className="mt-6 space-y-4">
        {reports.isPending && <p className="text-muted">{t('common.loading')}</p>}
        {reports.isError && <Alert tone="error">{errorMessage(reports.error, t)}</Alert>}
        {reports.data?.length === 0 && (
          <p className="card p-6 text-muted">{t(status === 'open' ? 'admin.reports.noneOpen' : 'admin.reports.noneResolved')}</p>
        )}
        {reports.data?.map((item) => (
          <ReportCard key={item.id} item={item} open={status === 'open'} />
        ))}
      </div>
    </AdminPage>
  )
}

function ReportCard({ item, open }: { item: ReportedComment; open: boolean }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  const queryClient = useQueryClient()
  const decide = useMutation({
    mutationFn: (action: ModerationAction) => api.patch(`/admin/comments/${item.id}`, { action }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin'] }),
  })
  const [confirmDelete, setConfirmDelete] = useState(false)

  return (
    <article className="card p-5 sm:p-6" aria-labelledby={`report-${item.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={`report-${item.id}`} className="text-sm text-muted">
            <span className="font-semibold text-ink">{item.author_name ?? t('comments.formerUser')}</span> ·{' '}
            {formatDate(item.created_at, lang)} ·{' '}
            <Link to={item.target_path} target="_blank" className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline" lang="ja">
              {item.target_name} <ExternalLink className="size-3.5" aria-hidden="true" />
            </Link>
          </h2>
        </div>
        <span
          className={
            'chip ' +
            (item.status === 'visible' ? 'bg-emerald-50 text-emerald-700' : item.status === 'hidden' ? 'bg-amber-50 text-amber-700' : 'bg-coral-50 text-coral-600')
          }
        >
          {t(`admin.reports.status.${item.status}`)}
        </span>
      </div>

      <blockquote className="mt-3 rounded-xl border border-line bg-page p-4 text-sm break-words whitespace-pre-line">{item.body}</blockquote>

      <h3 className="mt-4 text-sm font-semibold">{t('admin.reports.reasons', { count: item.reports.length })}</h3>
      <ul className="mt-2 space-y-1.5 text-sm">
        {item.reports.map((report) => (
          <li key={report.id} className="flex flex-wrap gap-x-2">
            <span className="break-words">“{report.reason}”</span>
            <span className="text-muted">
              — {report.reporter_name ?? t('comments.formerUser')}, {formatDate(report.created_at, lang)}
              {report.action && ` · ${t(`admin.reports.action.${report.action}`)}`}
            </span>
          </li>
        ))}
      </ul>

      {decide.isError && <Alert tone="error">{errorMessage(decide.error, t)}</Alert>}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
        {open && item.status === 'visible' && (
          <>
            <button type="button" className="btn-primary" onClick={() => decide.mutate('hide')} disabled={decide.isPending}>
              {t('admin.reports.hide')}
            </button>
            <button type="button" className="btn-outline" onClick={() => decide.mutate('dismiss')} disabled={decide.isPending}>
              {t('admin.reports.dismiss')}
            </button>
          </>
        )}
        {item.status === 'hidden' && (
          <button type="button" className="btn-outline" onClick={() => decide.mutate('restore')} disabled={decide.isPending}>
            {t('admin.reports.restore')}
          </button>
        )}
        {item.status !== 'deleted' &&
          (confirmDelete ? (
            <button type="button" className="ml-auto font-semibold text-coral-600 hover:underline" onClick={() => decide.mutate('delete')}>
              {t('admin.reports.reallyDelete')}
            </button>
          ) : (
            <button type="button" className="ml-auto text-sm font-semibold text-muted hover:text-coral-600" onClick={() => setConfirmDelete(true)}>
              {t('admin.reports.delete')}
            </button>
          ))}
      </div>
    </article>
  )
}
