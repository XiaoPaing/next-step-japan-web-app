import { Search, SlidersHorizontal, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'

import { Alert } from '@/components/form/Alert'
import { Pagination } from '@/components/Pagination'
import {
  filtersToQuery,
  PER_PAGE,
  queryToFilters,
  type SchoolFilters,
  SORTS,
  useMeta,
  useSchoolSearch,
} from '@/lib/catalog'
import { errorMessage } from '@/lib/errors'
import { prefectureName } from '@/lib/schoolDisplay'

import { SchoolFiltersPanel } from './SchoolFiltersPanel'
import { SchoolResultCard } from './SchoolResultCard'

/** "Find your school" (design p.6). All filters live in the URL, so links can be shared. */
export function SchoolSearchPage() {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  const [params, setParams] = useSearchParams()
  const filters = useMemo(() => queryToFilters(params), [params])
  const meta = useMeta()
  const search = useSchoolSearch(filters)
  const [panelOpen, setPanelOpen] = useState(false)

  /** Change some filters. Any change except the page number goes back to page 1. */
  function update(patch: Partial<SchoolFilters>) {
    const next = { ...filters, ...patch }
    if (!('page' in patch)) next.page = 1
    setParams(new URLSearchParams(filtersToQuery(next)), { replace: !('page' in patch) })
  }

  function goToPage(page: number) {
    update({ page })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const reset = () => setParams(new URLSearchParams(), { replace: true })

  const activeCount =
    filters.type.length +
    filters.field.length +
    (filters.prefecture.length || filters.region.length ? 1 : 0) +
    (filters.jlpt ? 1 : 0) +
    (filters.tuition_max ? 1 : 0) +
    (filters.no_eju ? 1 : 0)

  // "6 schools match · IT · Tokyo"
  const summary = [
    ...filters.field.map((f) => t(`field.${f}`)),
    ...filters.prefecture.map((p) => prefectureName(p, meta.data, lang)),
    ...filters.region.map((r) => t(`region.${r}`)),
  ]

  const total = search.data?.total ?? 0
  const panel = (
    <SchoolFiltersPanel filters={filters} meta={meta.data} onChange={update} onReset={reset} />
  )

  return (
    <div className="container-page py-8 sm:py-10">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-3xl sm:text-4xl">{t('pages.schools.title')}</h1>
          <p className="mt-2 text-muted">{t('pages.schools.subtitle')}</p>
        </div>
        <SearchBox value={filters.q} onSearch={(q) => update({ q })} />
      </div>

      <div className="mt-8 grid gap-6 md:grid-cols-[260px_1fr]">
        <aside className="card hidden h-fit p-5 md:block" aria-label={t('schools.filters')}>
          {panel}
        </aside>

        <section aria-labelledby="results-heading" aria-busy={search.isFetching}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 id="results-heading" className="text-sm text-muted" aria-live="polite">
              {search.data && (
                <>
                  <strong className="text-ink">{t('schools.count', { count: total })}</strong>
                  {/* Plain text, not a <span>, so the space before "·" isn't lost for screen readers. */}
                  {summary.length > 0 && ` · ${summary.join(' · ')}`}
                </>
              )}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPanelOpen(true)}
                className="btn-outline md:hidden"
              >
                <SlidersHorizontal className="size-4" aria-hidden="true" />
                {t('schools.filters')}
                {activeCount > 0 && (
                  <span className="rounded-full bg-brand-600 px-1.5 text-xs text-white">
                    {activeCount}
                  </span>
                )}
              </button>
              <label htmlFor="sort" className="hidden text-sm text-muted sm:block">
                {t('schools.sortBy')}
              </label>
              <select
                id="sort"
                value={filters.sort}
                onChange={(e) => update({ sort: e.target.value })}
                className="rounded-xl border border-line bg-white px-3 py-2 text-sm font-medium"
              >
                {SORTS.map((sort) => (
                  <option key={sort} value={sort}>
                    {t(`schools.sort.${sort}`)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {search.isPending ? (
            <ul className="space-y-3" aria-label={t('common.loading')}>
              {[0, 1, 2].map((i) => (
                <li key={i} className="card h-36 animate-pulse bg-white" />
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
              <p className="text-lg font-bold">{t('schools.noResults')}</p>
              <p className="mt-2 text-sm text-muted">{t('schools.noResultsHint')}</p>
              {activeCount + (filters.q ? 1 : 0) > 0 && (
                <button type="button" onClick={reset} className="btn-primary mt-6">
                  {t('schools.clearFilters')}
                </button>
              )}
            </div>
          ) : (
            <>
              <ul className={`space-y-3 transition-opacity ${search.isPlaceholderData ? 'opacity-60' : ''}`}>
                {search.data.items.map((school) => (
                  <li key={school.id}>
                    <SchoolResultCard school={school} meta={meta.data} />
                  </li>
                ))}
              </ul>
              <Pagination page={filters.page} total={total} perPage={PER_PAGE} onPage={goToPage} />
            </>
          )}
        </section>
      </div>

      {panelOpen && (
        <FilterSheet onClose={() => setPanelOpen(false)} total={total}>
          {panel}
        </FilterSheet>
      )}
    </div>
  )
}

/** Search box: searches after you stop typing for a moment (not on every key). */
function SearchBox({ value, onSearch }: { value: string; onSearch: (q: string) => void }) {
  const { t } = useTranslation()
  const [text, setText] = useState(value)
  const [lastValue, setLastValue] = useState(value)

  // The URL changed from outside (e.g. Reset): show the new value.
  if (value !== lastValue) {
    setLastValue(value)
    setText(value)
  }

  useEffect(() => {
    if (text.trim() === value.trim()) return
    const timer = setTimeout(() => onSearch(text), 350)
    return () => clearTimeout(timer)
  }, [text, value, onSearch])

  return (
    <form
      role="search"
      className="relative w-full md:max-w-sm"
      onSubmit={(e) => {
        e.preventDefault()
        onSearch(text)
      }}
    >
      <Search
        className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted"
        aria-hidden="true"
      />
      <input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={t('schools.searchPlaceholder')}
        aria-label={t('schools.searchLabel')}
        className="w-full rounded-xl border border-line bg-white py-3 pl-12 pr-4 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
      />
    </form>
  )
}

/** On phones: the filters slide up as a full-height panel. */
function FilterSheet({
  children,
  onClose,
  total,
}: {
  children: React.ReactNode
  onClose: () => void
  total: number
}) {
  const { t } = useTranslation()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden' // don't scroll the page behind the panel
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label={t('schools.filters')}>
      <button
        type="button"
        className="absolute inset-0 bg-ink/40"
        aria-label={t('common.close')}
        onClick={onClose}
      />
      <div className="absolute inset-x-0 bottom-0 flex max-h-[90dvh] flex-col rounded-t-2xl bg-white">
        <div className="flex justify-end p-3">
          <button type="button" onClick={onClose} className="rounded-lg p-2 hover:bg-page" aria-label={t('common.close')}>
            <X className="size-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 pb-4">{children}</div>
        <div className="border-t border-line p-4">
          <button type="button" className="btn-primary w-full py-3" onClick={onClose}>
            {t('schools.showResults', { count: total })}
          </button>
        </div>
      </div>
    </div>
  )
}
