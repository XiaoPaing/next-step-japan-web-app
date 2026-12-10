import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'

import { Alert } from '@/components/form/Alert'
import { SearchBox } from '@/components/SearchBox'
import { type ScholarshipListRow, type SchoolListRow, useAdminList } from '@/lib/admin'
import { useMeta } from '@/lib/catalog'
import { errorMessage } from '@/lib/errors'
import { formatDate, pickText } from '@/lib/format'
import { prefectureName } from '@/lib/schoolDisplay'

import { AdminPage, PendingChip, StatusChip } from './AdminBits'

const STATUSES = ['', 'draft', 'published', 'archived'] as const

/** Search box + status tabs, kept in the URL (?q=&status=). */
function useListFilters() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const status = params.get('status') ?? ''
  const query = new URLSearchParams({ per_page: '100' })
  if (q) query.set('q', q)
  if (status) query.set('status', status)

  function update(next: { q?: string; status?: string }) {
    const p = new URLSearchParams()
    const nq = next.q ?? q
    const ns = next.status ?? status
    if (nq) p.set('q', nq)
    if (ns) p.set('status', ns)
    setParams(p, { replace: true })
  }
  return { q, status, query: query.toString(), update }
}

function Toolbar({ q, status, update, searchLabel }: ReturnType<typeof useListFilters> & { searchLabel: string }) {
  const { t } = useTranslation()
  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label={t('admin.statusFilter')}>
        {STATUSES.map((s) => (
          <button
            key={s || 'all'}
            type="button"
            aria-pressed={status === s}
            onClick={() => update({ status: s })}
            className={
              'rounded-full border px-4 py-1.5 text-sm font-semibold ' +
              (status === s ? 'border-navy-900 bg-navy-900 text-white' : 'border-line bg-white hover:bg-page')
            }
          >
            {s ? t(`admin.status.${s}`) : t('scholarships.all')}
          </button>
        ))}
      </div>
      <SearchBox value={q} onSearch={(value) => update({ q: value })} label={searchLabel} placeholder={searchLabel} />
    </div>
  )
}

const th = 'px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-muted'
const td = 'px-4 py-3 align-middle'

export function AdminSchoolsPage() {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  const filters = useListFilters()
  const list = useAdminList<SchoolListRow>('schools', filters.query)
  const meta = useMeta()

  return (
    <AdminPage>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">{t('admin.nav.schools')}</h1>
        <Link to="/admin/schools/new" className="btn-primary">
          <Plus className="size-4" aria-hidden="true" /> {t('admin.newSchool')}
        </Link>
      </div>
      <Toolbar {...filters} searchLabel={t('admin.searchSchools')} />

      <div className="card relative mt-4 overflow-x-auto">
        {list.isError ? (
          <div className="p-4">
            <Alert tone="error">{errorMessage(list.error, t)}</Alert>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-line">
              <tr>
                <th className={th}>{t('admin.col.name')}</th>
                <th className={th}>{t('admin.col.type')}</th>
                <th className={th}>{t('admin.col.prefecture')}</th>
                <th className={th}>{t('admin.col.majors')}</th>
                <th className={th}>{t('admin.col.status')}</th>
                <th className={th}>{t('admin.col.updated')}</th>
              </tr>
            </thead>
            <tbody>
              {list.data?.items.map((s) => (
                <tr key={s.id} className="border-b border-line last:border-0 hover:bg-page">
                  <td className={td}>
                    <Link to={`/admin/schools/${s.id}`} className="font-semibold text-brand-700 hover:underline">
                      {pickText(s.name_ja, s.name_en, lang).text}
                    </Link>
                    <div className="text-xs text-muted">{s.slug}</div>
                  </td>
                  <td className={td}>{t(`schoolType.${s.type}`)}</td>
                  <td className={td}>{prefectureName(s.prefecture, meta.data, lang)}</td>
                  <td className={td}>{s.majors_count}</td>
                  <td className={td}>
                    <div className="flex flex-wrap gap-1">
                      <StatusChip status={s.status} />
                      <PendingChip count={s.pending_count} />
                    </div>
                  </td>
                  <td className={`${td} text-muted`}>{formatDate(s.updated_at, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {list.data?.items.length === 0 && <p className="p-6 text-center text-muted">{t('admin.noRecords')}</p>}
      </div>
    </AdminPage>
  )
}

export function AdminScholarshipsPage() {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  const filters = useListFilters()
  const list = useAdminList<ScholarshipListRow>('scholarships', filters.query)

  return (
    <AdminPage>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">{t('admin.nav.scholarships')}</h1>
        <Link to="/admin/scholarships/new" className="btn-primary">
          <Plus className="size-4" aria-hidden="true" /> {t('admin.newScholarship')}
        </Link>
      </div>
      <Toolbar {...filters} searchLabel={t('admin.searchScholarships')} />

      <div className="card relative mt-4 overflow-x-auto">
        {list.isError ? (
          <div className="p-4">
            <Alert tone="error">{errorMessage(list.error, t)}</Alert>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-line">
              <tr>
                <th className={th}>{t('admin.col.name')}</th>
                <th className={th}>{t('admin.col.provider')}</th>
                <th className={th}>{t('schools.deadline')}</th>
                <th className={th}>{t('admin.col.status')}</th>
                <th className={th}>{t('admin.col.updated')}</th>
              </tr>
            </thead>
            <tbody>
              {list.data?.items.map((s) => (
                <tr key={s.id} className="border-b border-line last:border-0 hover:bg-page">
                  <td className={td}>
                    <Link to={`/admin/scholarships/${s.id}`} className="font-semibold text-brand-700 hover:underline">
                      {pickText(s.name_ja, s.name_en, lang).text}
                    </Link>
                    <div className="text-xs text-muted">{s.slug}</div>
                  </td>
                  <td className={td}>{t(`providerType.${s.provider_type}`)}</td>
                  <td className={td}>{s.application_end ? formatDate(s.application_end, lang) : '–'}</td>
                  <td className={td}>
                    <div className="flex flex-wrap gap-1">
                      <StatusChip status={s.status} />
                      <PendingChip count={s.pending_count} />
                    </div>
                  </td>
                  <td className={`${td} text-muted`}>{formatDate(s.updated_at, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {list.data?.items.length === 0 && <p className="p-6 text-center text-muted">{t('admin.noRecords')}</p>}
      </div>
    </AdminPage>
  )
}
