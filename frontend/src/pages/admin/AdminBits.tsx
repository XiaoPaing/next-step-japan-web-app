import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Alert } from '@/components/form/Alert'
import { currentLanguage } from '@/i18n'
import { api } from '@/lib/api'
import { type AdminKind, type AdminRecord, recordPath, type Status } from '@/lib/admin'
import { errorMessage } from '@/lib/errors'
import { formatDate } from '@/lib/format'

import type { Notice } from './useRecordEditor'

/** "Draft" / "Published" / "Archived" chip (design p.15). */
export function StatusChip({ status }: { status: Status }) {
  const { t } = useTranslation()
  const style = {
    draft: 'bg-page text-muted',
    published: 'bg-emerald-50 text-emerald-700',
    archived: 'bg-coral-50 text-coral-800',
  }[status]
  return <span className={`chip ${style}`}>{t(`admin.status.${status}`)}</span>
}

/** "3 waiting" chip for records with unreviewed changes. */
export function PendingChip({ count }: { count: number }) {
  const { t } = useTranslation()
  if (count === 0) return null
  return <span className="chip bg-coral-100 text-ink">{t('admin.pendingCount', { count })}</span>
}

/** Page frame: back link, title, status, and the save button. */
export function EditorHeader({
  backTo,
  backLabel,
  title,
  status,
  isNew,
  isDraft,
  dirtyCount,
  saving,
  onSave,
}: {
  backTo: string
  backLabel: string
  title: string
  status?: Status
  isNew: boolean
  isDraft: boolean
  dirtyCount: number
  saving: boolean
  onSave: () => void
}) {
  const { t } = useTranslation()
  const label = isNew ? t('admin.createDraft') : isDraft ? t('admin.save') : t('admin.sendToReview')

  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <Link to={backTo} className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:underline">
          <ArrowLeft className="size-4" aria-hidden="true" />
          {backLabel}
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl sm:text-3xl">{title}</h1>
          {status && <StatusChip status={status} />}
        </div>
      </div>
      <div className="flex items-center gap-3">
        {!isNew && dirtyCount > 0 && (
          <span className="text-sm text-muted">{t('admin.unsaved', { count: dirtyCount })}</span>
        )}
        <button
          type="button"
          className="btn-primary px-5 py-2.5"
          onClick={onSave}
          disabled={saving || (!isNew && dirtyCount === 0)}
        >
          {saving ? t('form.working') : label}
        </button>
      </div>
    </div>
  )
}

export function NoticeBar({ notice }: { notice: Notice | null }) {
  if (!notice) return null
  return (
    <div className="mt-4">
      <Alert tone={notice.tone}>{notice.text}</Alert>
    </div>
  )
}

/** The "How saving works" box from the design. */
export function HowSavingWorks({ isDraft, isNew }: { isDraft: boolean; isNew: boolean }) {
  const { t } = useTranslation()
  return (
    <aside className="rounded-card bg-brand-50 p-4 text-sm">
      <h2 className="font-bold">{t('admin.howSaving.title')}</h2>
      <p className="mt-1 text-ink/80">
        {isNew ? t('admin.howSaving.new') : isDraft ? t('admin.howSaving.draft') : t('admin.howSaving.published')}
      </p>
    </aside>
  )
}

/** Padding for every admin page. */
export function AdminPage({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-7xl p-4 sm:p-6 lg:p-8">{children}</div>
}

/**
 * Publish (goes to review) / Unpublish (hidden at once) / Mark as checked.
 * Schools and majors can publish their draft parts together with them.
 */
export function RecordActions({
  kind,
  record,
  withChildren = false,
}: {
  kind: AdminKind
  record: AdminRecord
  withChildren?: boolean
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [includeChildren, setIncludeChildren] = useState(true)
  const [message, setMessage] = useState<Notice | null>(null)
  const publishWaiting = record.pending.status === 'published'

  const run = useMutation({
    mutationFn: async (action: 'publish' | 'unpublish' | 'verify') => {
      const path = `${recordPath(kind, record.id)}/${action}`
      if (action === 'publish') {
        return { action, result: await api.post<{ proposals: number }>(path, { include_children: withChildren && includeChildren }) }
      }
      await api.post(path)
      return { action, result: null }
    },
    onSuccess: ({ action, result }) => {
      void queryClient.invalidateQueries({ queryKey: ['admin'] })
      const text =
        action === 'publish'
          ? t('admin.publish.sent', { count: result?.proposals ?? 0 })
          : action === 'unpublish'
            ? t('admin.publish.unpublished')
            : t('admin.publish.verified')
      setMessage({ tone: 'success', text })
    },
    onError: (err) => setMessage({ tone: 'error', text: errorMessage(err, t) }),
  })

  return (
    <div className="card mt-4 flex flex-wrap items-center gap-3 p-4 text-sm">
      {record.status === 'published' ? (
        <>
          <span className="text-muted">
            {t('common.lastChecked')}:{' '}
            {record.last_verified_at ? formatDate(record.last_verified_at, currentLanguage()) : t('common.noData')}
          </span>
          <button type="button" className="btn-outline" disabled={run.isPending} onClick={() => run.mutate('verify')}>
            {t('admin.publish.verify')}
          </button>
          {withChildren && (
            // e.g. a new major added to a school that is already published
            <button type="button" className="btn-outline" disabled={run.isPending} onClick={() => run.mutate('publish')}>
              {t('admin.publish.publishParts')}
            </button>
          )}
          <button
            type="button"
            className="btn-outline text-coral-800"
            disabled={run.isPending}
            onClick={() => window.confirm(t('admin.publish.confirmUnpublish')) && run.mutate('unpublish')}
          >
            {t('admin.publish.unpublish')}
          </button>
        </>
      ) : publishWaiting ? (
        <span className="chip bg-coral-100 text-ink">{t('admin.publish.waiting')}</span>
      ) : (
        <>
          <button type="button" className="btn-accent" disabled={run.isPending} onClick={() => run.mutate('publish')}>
            {t('admin.publish.publish')}
          </button>
          {withChildren && (
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="size-4 accent-brand-600"
                checked={includeChildren}
                onChange={(e) => setIncludeChildren(e.target.checked)}
              />
              {kind === 'schools' ? t('admin.publish.includeSchoolParts') : t('admin.publish.includeRoutes')}
            </label>
          )}
          <span className="text-xs text-muted">{t('admin.publish.hint')}</span>
        </>
      )}
      {message && (
        <p role={message.tone === 'error' ? 'alert' : 'status'} className={message.tone === 'error' ? 'text-coral-800' : 'text-emerald-700'}>
          {message.text}
        </p>
      )}
    </div>
  )
}
