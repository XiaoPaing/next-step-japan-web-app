import { X } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'

import { Alert } from '@/components/form/Alert'
import { Pagination } from '@/components/Pagination'
import { SearchBox } from '@/components/SearchBox'
import { useSchool } from '@/lib/catalog'
import { errorMessage } from '@/lib/errors'
import { formatYen, pickText } from '@/lib/format'
import {
  AMOUNT_STEPS,
  ELIGIBILITY_FLAGS,
  PROVIDER_TYPES,
  queryToScholarshipFilters,
  SCHOLARSHIP_SORTS,
  type ScholarshipFilters,
  scholarshipFiltersToQuery,
  SCHOLARSHIPS_PER_PAGE,
  useScholarshipSearch,
} from '@/lib/scholarships'

import { ScholarshipResultCard } from './ScholarshipResultCard'

/** "Find money for your studies." (design p.10) */
export function ScholarshipSearchPage() {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  const [params, setParams] = useSearchParams()
  const filters = useMemo(() => queryToScholarshipFilters(params), [params])
  const search = useScholarshipSearch(filters)

  function update(patch: Partial<ScholarshipFilters>) {
    const next = { ...filters, ...patch }
    if (!('page' in patch)) next.page = 1
    setParams(new URLSearchParams(scholarshipFiltersToQuery(next)), { replace: !('page' in patch) })
  }

  const total = search.data?.total ?? 0
  const hasFilters =
    Boolean(filters.q || filters.provider_type || filters.amount_min || filters.school) ||
    ELIGIBILITY_FLAGS.some((f) => filters[f])

  const tab = (active: boolean) =>
    'rounded-full border px-4 py-2 text-sm font-semibold transition-colors ' +
    (active ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white hover:border-brand-200')

  return (
    <>
      <section className="bg-navy-900 text-white">
        <div className="container-page flex flex-col gap-6 py-10 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-coral-500">
              {t('scholarships.eyebrow')}
            </p>
            <h1 className="mt-2 text-3xl sm:text-4xl">{t('pages.scholarships.title')}</h1>
            <p className="mt-2 max-w-xl text-white/75">{t('pages.scholarships.subtitle')}</p>
          </div>
          <SearchBox
            value={filters.q}
            onSearch={(q) => update({ q })}
            label={t('scholarships.searchLabel')}
            placeholder={t('scholarships.searchPlaceholder')}
          />
        </div>
      </section>

      <div className="container-page py-8">
        {filters.school && (
          <SchoolFilterBar schoolId={filters.school} lang={lang} onClear={() => update({ school: '' })} />
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('scholarships.provider')}>
            <span className="mr-1 text-sm text-muted">{t('scholarships.provider')}:</span>
            <button
              type="button"
              aria-pressed={!filters.provider_type}
              className={tab(!filters.provider_type)}
              onClick={() => update({ provider_type: '' })}
            >
              {t('scholarships.all')}
            </button>
            {PROVIDER_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                aria-pressed={filters.provider_type === type}
                className={tab(filters.provider_type === type)}
                onClick={() => update({ provider_type: type })}
              >
                {t(`providerType.${type}`)}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="sch-sort" className="text-sm text-muted">
              {t('schools.sortBy')}
            </label>
            <select
              id="sch-sort"
              value={filters.sort}
              onChange={(e) => update({ sort: e.target.value })}
              className="rounded-xl border border-line bg-white px-3 py-2 text-sm font-medium"
            >
              {SCHOLARSHIP_SORTS.map((sort) => (
                <option key={sort} value={sort}>
                  {t(`scholarships.sort.${sort}`)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_280px]">
          <section aria-labelledby="sch-results" aria-busy={search.isFetching} className="order-2 lg:order-1">
            <h2 id="sch-results" className="mb-3 min-h-5 text-sm text-muted" aria-live="polite">
              {search.data && (
                <strong className="text-ink">{t('scholarships.count', { count: total })}</strong>
              )}
            </h2>
            {search.isPending ? (
              <ul className="grid gap-4 md:grid-cols-2" aria-label={t('common.loading')}>
                {[0, 1, 2, 3].map((i) => (
                  <li key={i} className="card h-64 animate-pulse" />
                ))}
              </ul>
            ) : search.isError ? (
              <div className="space-y-4">
                <Alert tone="error">{errorMessage(search.error, t)}</Alert>
                <button type="button" className="btn-outline" onClick={() => void search.refetch()}>
                  {t('common.retry')}
                </button>
              </div>
            ) : total === 0 ? (
              <div className="card p-10 text-center">
                <p className="text-lg font-bold">{t('scholarships.noResults')}</p>
                <p className="mt-2 text-sm text-muted">{t('schools.noResultsHint')}</p>
                {hasFilters && (
                  <button
                    type="button"
                    onClick={() => setParams(new URLSearchParams(), { replace: true })}
                    className="btn-primary mt-6"
                  >
                    {t('schools.clearFilters')}
                  </button>
                )}
              </div>
            ) : (
              <>
                <ul className={`grid gap-4 md:grid-cols-2 ${search.isPlaceholderData ? 'opacity-60' : ''}`}>
                  {search.data.items.map((s) => (
                    <li key={s.id}>
                      <ScholarshipResultCard scholarship={s} />
                    </li>
                  ))}
                </ul>
                <Pagination
                  page={filters.page}
                  total={total}
                  perPage={SCHOLARSHIPS_PER_PAGE}
                  onPage={(page) => {
                    update({ page })
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                />
              </>
            )}
          </section>

          <aside className="order-1 lg:order-2">
            <section aria-labelledby="eligibility" className="card space-y-4 p-5">
              <h2 id="eligibility" className="text-lg font-bold">
                {t('scholarships.eligibility')}
              </h2>
              {ELIGIBILITY_FLAGS.map((flag) => (
                <label key={flag} className="flex cursor-pointer items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    className="size-4 accent-brand-600"
                    checked={filters[flag]}
                    onChange={(e) => update({ [flag]: e.target.checked })}
                  />
                  {t(`scholarships.flag.${flag}`)}
                </label>
              ))}
              <div>
                <label htmlFor="amount-min" className="mb-1.5 block text-sm font-semibold">
                  {t('scholarships.minAmount')}
                </label>
                <select
                  id="amount-min"
                  value={filters.amount_min}
                  onChange={(e) => update({ amount_min: e.target.value })}
                  className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm"
                >
                  <option value="">{t('scholarships.anyAmount')}</option>
                  {AMOUNT_STEPS.map((amount) => (
                    <option key={amount} value={amount}>
                      {t('scholarships.atLeast', { amount: formatYen(amount, lang) })}
                    </option>
                  ))}
                </select>
              </div>
            </section>
          </aside>
        </div>
      </div>
    </>
  )
}

/** "Scholarships for Minato International University · Show all" (from a school page). */
function SchoolFilterBar({
  schoolId,
  lang,
  onClear,
}: {
  schoolId: string
  lang: 'en' | 'ja'
  onClear: () => void
}) {
  const { t } = useTranslation()
  const school = useSchool(schoolId)
  const name = school.data ? pickText(school.data.name_ja, school.data.name_en, lang).text : '…'

  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-card bg-brand-50 p-4 text-sm">
      <p>
        {t('scholarships.forSchool')}{' '}
        {school.data ? (
          <Link to={`/schools/${school.data.slug}`} className="font-semibold text-brand-700 hover:underline">
            {name}
          </Link>
        ) : (
          <span className="font-semibold">{name}</span>
        )}
      </p>
      <button type="button" onClick={onClear} className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline">
        <X className="size-4" aria-hidden="true" />
        {t('scholarships.showAll')}
      </button>
    </div>
  )
}
