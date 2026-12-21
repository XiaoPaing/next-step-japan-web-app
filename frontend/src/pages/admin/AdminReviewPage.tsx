import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, ArrowUpRight, Check, ExternalLink, Pencil, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Alert } from '@/components/form/Alert'
import { api } from '@/lib/api'
import {
  type ProposalRow,
  type ProposalStatus,
  type SchoolListRow,
  useAdminList,
  useProposals,
} from '@/lib/admin'
import type { FieldDef } from '@/lib/adminFields'
import { errorMessage } from '@/lib/errors'
import { formatDate } from '@/lib/format'

import { AdminPage } from './AdminBits'
import { displayValue, findField, recordLink } from './fieldDisplay'

const TABS: ProposalStatus[] = ['pending', 'approved', 'rejected']

/** "Review changes" (HLD flow F7): approve or reject what other admins changed. */
export function AdminReviewPage() {
  const { t } = useTranslation()
  const [tab, setTab] = useState<ProposalStatus>('pending')
  const proposals = useProposals(tab)
  const schools = useAdminList<SchoolListRow>('schools', 'per_page=100')
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)

  const action = useMutation({
    mutationFn: async (args: { kind: 'approve' | 'reject'; ids: number[]; value?: unknown }) => {
      if (args.ids.length === 1) {
        const body = args.kind === 'approve' ? ('value' in args ? { new_value: args.value } : {}) : undefined
        return api.post(`/admin/proposals/${args.ids[0]}/${args.kind}`, body)
      }
      return api.post(`/admin/proposals/${args.kind}`, { ids: args.ids })
    },
    onSuccess: () => {
      setError(null)
      void queryClient.invalidateQueries({ queryKey: ['admin'] })
    },
    onError: (err) => setError(errorMessage(err, t)),
  })

  // One card per save (change set), newest first.
  const groups = new Map<string, ProposalRow[]>()
  for (const p of proposals.data?.items ?? []) {
    groups.set(p.change_set_id, [...(groups.get(p.change_set_id) ?? []), p])
  }
  // A CSV import of many schools makes hundreds of small cards; approve the shown ones at once.
  // Changes found automatically are left out on purpose: those are checked one by one.
  const csvIds = tab === 'pending' ? (proposals.data?.items ?? []).filter((p) => p.source === 'csv').map((p) => p.id) : []

  return (
    <AdminPage>
      <h1 className="text-3xl">{t('admin.nav.review')}</h1>
      <p className="mt-2 max-w-2xl text-muted">{t('admin.review.intro')}</p>

      <div className="mt-6 flex gap-2" role="group" aria-label={t('admin.statusFilter')}>
        {TABS.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={tab === s}
            onClick={() => setTab(s)}
            className={
              'rounded-full border px-4 py-1.5 text-sm font-semibold ' +
              (tab === s ? 'border-navy-900 bg-navy-900 text-white' : 'border-line bg-white hover:bg-page')
            }
          >
            {t(`admin.review.tab.${s}`)}
          </button>
        ))}
      </div>

      {error && (
        <div className="mt-4">
          <Alert tone="error">{error}</Alert>
        </div>
      )}

      {proposals.isPending ? (
        <div className="card mt-6 h-40 animate-pulse" aria-busy="true" />
      ) : proposals.isError ? (
        <div className="mt-6">
          <Alert tone="error">{errorMessage(proposals.error, t)}</Alert>
        </div>
      ) : groups.size === 0 ? (
        <p className="card mt-6 p-6 text-center text-muted">
          {tab === 'pending' ? t('admin.nothingWaiting') : t('admin.noRecords')}
        </p>
      ) : (
        <div className="mt-6 space-y-4">
          {csvIds.length > 1 && (
            <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
              <p className="text-sm text-muted">{t('admin.review.csvBulkHint')}</p>
              <button
                type="button"
                className="btn-primary"
                disabled={action.isPending}
                onClick={() =>
                  window.confirm(t('admin.review.confirmCsvAll', { count: csvIds.length })) &&
                  action.mutate({ kind: 'approve', ids: csvIds })
                }
              >
                {t('admin.review.approveCsvAll', { count: csvIds.length })}
              </button>
            </div>
          )}
          {[...groups.entries()].map(([setId, rows]) => (
            <ChangeSetCard
              key={setId}
              rows={rows}
              reviewable={tab === 'pending'}
              busy={action.isPending}
              schools={schools.data?.items ?? []}
              onAction={(kind, ids, value) =>
                action.mutate(value === undefined ? { kind, ids } : { kind, ids, value })
              }
            />
          ))}
        </div>
      )}
    </AdminPage>
  )
}

function ChangeSetCard({
  rows,
  reviewable,
  busy,
  schools,
  onAction,
}: {
  rows: ProposalRow[]
  reviewable: boolean
  busy: boolean
  schools: SchoolListRow[]
  onAction: (kind: 'approve' | 'reject', ids: number[], value?: unknown) => void
}) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  const first = rows[0]
  const ids = rows.map((r) => r.id)
  // A save can touch several records (e.g. "publish the school and its majors").
  const records = [...new Map(rows.map((r) => [`${r.target_table}:${r.target_id}`, r])).values()]

  return (
    <section className="card p-5" aria-label={first.target_label}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <ul className="space-y-0.5">
            {records.map((r) => {
              // The official page where the reviewer can compare the new values.
              const evidence = rows.find(
                (x) => x.target_table === r.target_table && x.target_id === r.target_id && x.evidence_url,
              )?.evidence_url
              return (
                <li key={`${r.target_table}:${r.target_id}`} className="flex flex-wrap items-center gap-x-3">
                  <Link
                    to={recordLink(r.target_table, r.target_id)}
                    className="inline-flex items-center gap-1 font-bold text-brand-700 hover:underline"
                  >
                    {r.target_label} <ExternalLink className="size-3.5" aria-hidden="true" />
                  </Link>
                  {evidence && (
                    <a
                      href={evidence}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline"
                    >
                      {t('admin.review.checkSource')} <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    </a>
                  )}
                </li>
              )
            })}
          </ul>
          <p className="mt-1 text-xs text-muted">
            <span className={`chip mr-1 ${first.source === 'crawler' ? 'bg-amber-50 text-amber-700' : 'bg-page text-muted'}`}>
              {t(`admin.review.source.${first.source}`)}
            </span>
            {first.created_by_name} · {formatDate(first.created_at, lang)}
            {first.reviewed_at && ` · ${t('admin.review.reviewed')} ${formatDate(first.reviewed_at, lang)}`}
          </p>
        </div>
        {reviewable && rows.length > 1 && (
          <div className="flex gap-2">
            <button type="button" className="btn-outline" disabled={busy} onClick={() => onAction('reject', ids)}>
              {t('admin.review.rejectAll')}
            </button>
            <button type="button" className="btn-primary" disabled={busy} onClick={() => onAction('approve', ids)}>
              {t('admin.review.approveAll', { count: rows.length })}
            </button>
          </div>
        )}
      </div>

      <div className="relative mt-4 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line">
            <tr>
              {['field', 'before', 'after'].map((col) => (
                <th key={col} className="px-3 py-2 text-left text-xs font-bold uppercase tracking-wider text-muted">
                  {t(`admin.col.${col}`)}
                </th>
              ))}
              {reviewable && <th className="px-3 py-2" />}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <ProposalLine
                key={row.id}
                row={row}
                showRecord={records.length > 1}
                reviewable={reviewable}
                busy={busy}
                schools={schools}
                onAction={onAction}
              />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/** Fields whose value can be corrected here before approving. */
const EDITABLE: FieldDef['type'][] = ['text', 'textarea', 'url', 'number', 'date', 'select', 'jlpt']

function ProposalLine({
  row,
  showRecord,
  reviewable,
  busy,
  schools,
  onAction,
}: {
  row: ProposalRow
  showRecord: boolean
  reviewable: boolean
  busy: boolean
  schools: SchoolListRow[]
  onAction: (kind: 'approve' | 'reject', ids: number[], value?: unknown) => void
}) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  const field = findField(row.target_table, row.field)
  const show = (value: unknown) => displayValue(field, row.field, value, t, lang, { schools })
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(row.new_value === null ? '' : String(row.new_value))
  const canEdit = reviewable && field !== undefined && EDITABLE.includes(field.type)
  // Someone changed the live value after this proposal was made.
  const changedSince = JSON.stringify(row.current_value) !== JSON.stringify(row.old_value)
  const fieldLabel = row.field === 'status' ? t('adminField.status') : t(`adminField.${row.field}`)

  function approveEdited() {
    const value = draft.trim() === '' ? null : field?.type === 'number' ? Number(draft) : draft.trim()
    onAction('approve', [row.id], value)
    setEditing(false)
  }

  return (
    <tr className="border-b border-line align-top last:border-0">
      <td className="px-3 py-3">
        <span className="font-semibold">{fieldLabel}</span>
        {showRecord && <div className="text-xs text-muted">{row.target_label}</div>}
      </td>
      <td className="px-3 py-3 text-muted">
        <span className="line-through">{show(row.old_value)}</span>
        {reviewable && changedSince && (
          <p className="mt-1 flex items-start gap-1 text-xs text-coral-800">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            {t('admin.review.changedSince', { value: show(row.current_value) })}
          </p>
        )}
      </td>
      <td className="px-3 py-3">
        {editing ? (
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            type={field?.type === 'number' ? 'number' : field?.type === 'date' ? 'date' : 'text'}
            aria-label={t('admin.review.correctedValue', { field: fieldLabel })}
            className="w-full min-w-40 rounded-lg border border-line px-2 py-1.5"
          />
        ) : (
          <span className="font-semibold">{show(row.new_value)}</span>
        )}
        {row.evidence_quote && (
          // Compare this sentence with the official page before approving.
          <p className="mt-1 text-xs text-muted">
            {t('admin.review.quote')}: <q lang="ja">{row.evidence_quote}</q>
          </p>
        )}
      </td>
      {reviewable && (
        <td className="whitespace-nowrap px-3 py-3 text-right">
          {editing ? (
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-outline px-3 py-1.5" onClick={() => setEditing(false)}>
                {t('admin.review.cancel')}
              </button>
              <button type="button" className="btn-primary px-3 py-1.5" disabled={busy} onClick={approveEdited}>
                {t('admin.review.approveEdited')}
              </button>
            </div>
          ) : (
            <div className="flex justify-end gap-1">
              {canEdit && (
                <button
                  type="button"
                  className="rounded-lg p-2 hover:bg-page"
                  aria-label={t('admin.review.edit', { field: fieldLabel })}
                  onClick={() => setEditing(true)}
                >
                  <Pencil className="size-4" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                className="rounded-lg p-2 text-coral-800 hover:bg-coral-50"
                aria-label={t('admin.review.reject', { field: fieldLabel })}
                disabled={busy}
                onClick={() => onAction('reject', [row.id])}
              >
                <X className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="rounded-lg p-2 text-emerald-700 hover:bg-emerald-50"
                aria-label={t('admin.review.approve', { field: fieldLabel })}
                disabled={busy}
                onClick={() => onAction('approve', [row.id])}
              >
                <Check className="size-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </td>
      )}
    </tr>
  )
}
