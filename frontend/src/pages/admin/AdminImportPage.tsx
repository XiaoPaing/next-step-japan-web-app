import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Download, FileSpreadsheet, Upload } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Alert } from '@/components/form/Alert'
import { api, ApiError } from '@/lib/api'
import {
  IMPORT_KINDS,
  type ImportKind,
  type ImportResult,
  type TemplateColumns,
  useImportColumns,
  useImportHistory,
} from '@/lib/admin'
import { errorMessage } from '@/lib/errors'
import { formatDate } from '@/lib/format'

import { AdminPage } from './AdminBits'

/** Make a template file (column names only) and let the browser save it. */
function downloadTemplate(kind: ImportKind, columns: TemplateColumns) {
  const header = columns[kind].map((c) => c.name).join(',')
  // A BOM (the invisible character U+FEFF) first tells Excel the file is UTF-8,
  // so 日本語 isn't garbled. CRLF line ending, as Excel writes it.
  const bom = String.fromCharCode(0xfeff)
  const lineEnd = String.fromCharCode(13, 10)
  const blob = new Blob([bom + header + lineEnd], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${kind}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

/** CSV import (HLD M8): check a file first, then import it. */
export function AdminImportPage() {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  const queryClient = useQueryClient()
  const columns = useImportColumns()
  const history = useImportHistory()
  const [kind, setKind] = useState<ImportKind>('schools')
  const [file, setFile] = useState<File | null>(null)

  const run = useMutation({
    mutationFn: (dryRun: boolean) => {
      const form = new FormData()
      form.append('kind', kind)
      form.append('dry_run', dryRun ? 'true' : 'false')
      form.append('file', file!)
      return api.upload<ImportResult>('/admin/imports', form)
    },
    onSuccess: (result) => {
      if (!result.dry_run) void queryClient.invalidateQueries({ queryKey: ['admin'] })
    },
  })

  const headerProblem =
    run.error instanceof ApiError && run.error.code === 'csv_header'
      ? (run.error.details as { missing: string[]; unknown: string[] })
      : null

  return (
    <AdminPage>
      <h1 className="text-3xl">{t('admin.nav.import')}</h1>
      <p className="mt-2 max-w-2xl text-muted">{t('admin.import.intro')}</p>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_320px]">
        <section className="card space-y-5 p-5 sm:p-6" aria-labelledby="import-form">
          <h2 id="import-form" className="sr-only">
            {t('admin.nav.import')}
          </h2>
          <div>
            <label htmlFor="import-kind" className="mb-1.5 block text-sm font-semibold">
              1 · {t('admin.import.kind')}
            </label>
            <div className="flex flex-wrap gap-2">
              <select
                id="import-kind"
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value as ImportKind)
                  run.reset()
                }}
                className="min-w-64 rounded-xl border border-line bg-white px-3 py-2.5 text-sm"
              >
                {IMPORT_KINDS.map((k, i) => (
                  <option key={k} value={k}>
                    {i + 1}. {t(`admin.import.kinds.${k}`)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn-outline"
                disabled={!columns.data}
                onClick={() => columns.data && downloadTemplate(kind, columns.data)}
              >
                <Download className="size-4" aria-hidden="true" /> {t('admin.import.template')}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="import-file" className="mb-1.5 block text-sm font-semibold">
              2 · {t('admin.import.file')}
            </label>
            <input
              id="import-file"
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null)
                run.reset()
              }}
              className="block w-full rounded-xl border border-dashed border-brand-300 bg-brand-50 p-4 text-sm file:mr-4 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-2 file:font-semibold"
            />
          </div>

          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn-outline" disabled={!file || run.isPending} onClick={() => run.mutate(true)}>
              <FileSpreadsheet className="size-4" aria-hidden="true" /> {t('admin.import.check')}
            </button>
            <button type="button" className="btn-primary" disabled={!file || run.isPending} onClick={() => run.mutate(false)}>
              <Upload className="size-4" aria-hidden="true" /> {t('admin.import.import')}
            </button>
            {run.isPending && <span className="self-center text-sm text-muted">{t('form.working')}</span>}
          </div>

          {run.isError &&
            (headerProblem ? (
              <Alert tone="error">
                <p className="font-semibold">{t('admin.import.headerProblem')}</p>
                {headerProblem.missing.length > 0 && (
                  <p>
                    {t('admin.import.missingColumns')}: <code lang="en">{headerProblem.missing.join(', ')}</code>
                  </p>
                )}
                {headerProblem.unknown.length > 0 && (
                  <p>
                    {t('admin.import.unknownColumns')}: <code lang="en">{headerProblem.unknown.join(', ')}</code>
                  </p>
                )}
              </Alert>
            ) : (
              <Alert tone="error">{errorMessage(run.error, t)}</Alert>
            ))}

          {run.data && <ResultPanel result={run.data} />}
        </section>

        <aside className="space-y-3 rounded-card bg-brand-50 p-4 text-sm">
          <h2 className="font-bold">{t('admin.import.howTitle')}</h2>
          <ul className="list-disc space-y-1.5 pl-5 text-ink/80">
            <li>{t('admin.import.howOrder')}</li>
            <li>{t('admin.import.howNew')}</li>
            <li>{t('admin.import.howEmpty')}</li>
            <li>{t('admin.import.howExcel')}</li>
          </ul>
        </aside>
      </div>

      <section className="mt-8" aria-labelledby="import-history">
        <h2 id="import-history" className="text-lg font-bold">
          {t('admin.import.history')}
        </h2>
        {history.data && history.data.length > 0 ? (
          <div className="card relative mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-line">
                <tr>
                  {['date', 'file', 'kind', 'rows', 'by'].map((col) => (
                    <th key={col} className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-muted">
                      {t(`admin.import.col.${col}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {history.data.map((job) => (
                  <tr key={job.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-3 text-muted">{formatDate(job.started_at, lang)}</td>
                    <td className="px-4 py-3 font-semibold">{job.filename}</td>
                    <td className="px-4 py-3">{t(`admin.import.kinds.${job.target_table}`)}</td>
                    <td className="px-4 py-3">
                      {t('admin.import.rowsOk', { count: job.rows_ok })}
                      {job.rows_failed > 0 && (
                        <span className="ml-2 text-coral-800">{t('admin.import.rowsFailed', { count: job.rows_failed })}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted">{job.started_by_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="card mt-3 p-6 text-center text-muted">{t('admin.import.noHistory')}</p>
        )}
      </section>
    </AdminPage>
  )
}

/** What a check or an import found: counts + every row error. */
function ResultPanel({ result }: { result: ImportResult }) {
  const { t } = useTranslation()
  const stats: [string, number][] = [
    ['created', result.created],
    ['updated', result.updated],
    ['proposed', result.proposed],
    ['unchanged', result.unchanged],
    ['failed', result.failed],
  ]

  return (
    <div className="space-y-4" aria-live="polite">
      <Alert tone={result.failed > 0 ? 'error' : 'success'}>
        {result.dry_run
          ? t('admin.import.checked', { count: result.rows_total })
          : t('admin.import.done', { count: result.rows_total - result.failed })}
      </Alert>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {stats.map(([key, value]) => (
          <div key={key} className={`rounded-xl p-3 ${key === 'failed' && value > 0 ? 'bg-coral-50' : 'bg-page'}`}>
            <dt className="text-xs text-muted">{t(`admin.import.stat.${key}`)}</dt>
            <dd className="mt-1 text-2xl font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      {!result.dry_run && result.proposed > 0 && (
        <Link to="/admin/review" className="btn-primary">
          {t('admin.import.goReview')}
        </Link>
      )}
      {result.errors.length > 0 && (
        <div className="relative overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-sm">
            <caption className="px-4 py-2 text-left font-semibold">{t('admin.import.errors')}</caption>
            <thead className="border-y border-line bg-page">
              <tr>
                <th className="px-4 py-2 text-left">{t('admin.import.col.row')}</th>
                <th className="px-4 py-2 text-left">{t('admin.import.col.column')}</th>
                <th className="px-4 py-2 text-left">{t('admin.import.col.problem')}</th>
              </tr>
            </thead>
            <tbody>
              {result.errors.map((e, i) => (
                <tr key={i} className="border-b border-line last:border-0">
                  <td className="px-4 py-2">{e.row}</td>
                  <td className="px-4 py-2">
                    <code lang="en">{e.column || '—'}</code>
                  </td>
                  {/* Messages come from the server, in English */}
                  <td className="px-4 py-2" lang="en">
                    {e.message}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
