import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

interface Props {
  page: number
  total: number
  perPage: number
  onPage: (page: number) => void
}

/** "← Prev  1 2 3  Next →". Hidden when everything fits on one page. */
export function Pagination({ page, total, perPage, onPage }: Props) {
  const { t } = useTranslation()
  const pages = Math.max(1, Math.ceil(total / perPage))
  if (pages <= 1) return null

  // Show at most 5 page numbers around the current page.
  const first = Math.max(1, Math.min(page - 2, pages - 4))
  const numbers = Array.from({ length: Math.min(5, pages) }, (_, i) => first + i)

  const button =
    'inline-flex h-10 min-w-10 items-center justify-center gap-1 rounded-lg border px-3 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40'

  return (
    <nav aria-label={t('common.pagination')} className="card mt-6 flex items-center justify-between gap-2 p-3">
      <button
        type="button"
        className={`${button} border-line bg-white hover:bg-page`}
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
        <span className="hidden sm:inline">{t('common.previous')}</span>
      </button>
      <ul className="flex gap-1">
        {numbers.map((n) => (
          // Phones (360 px) only have room for the current page and its neighbours.
          <li key={n} className={Math.abs(n - page) > 1 ? 'hidden sm:block' : undefined}>
            <button
              type="button"
              aria-current={n === page ? 'page' : undefined}
              aria-label={t('common.pageN', { page: n })}
              onClick={() => onPage(n)}
              className={
                `${button} ` +
                (n === page
                  ? 'border-brand-600 bg-brand-600 text-white'
                  : 'border-line bg-white hover:bg-page')
              }
            >
              {n}
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className={`${button} border-line bg-white hover:bg-page`}
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
      >
        <span className="hidden sm:inline">{t('common.next')}</span>
        <ChevronRight className="size-4" aria-hidden="true" />
      </button>
    </nav>
  )
}
