import { ArrowRight, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { COMPARE_MAX, type CompareType, useCompare, useCompareLists, useSaveCompare } from '@/lib/compare'
import { pickText } from '@/lib/format'

/** "Compare 2 / 3 [A] [C] Empty slot  Compare now →" (design p.6). Hidden until something is picked. */
export function CompareTray({ type }: { type: CompareType }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  const lists = useCompareLists()
  const ids = lists.data?.[type] ?? []
  const table = useCompare(type, ids)
  const save = useSaveCompare()
  if (ids.length === 0) return null

  function label(id: number): string {
    const item = table.data?.items.find((i) => i.id === id)
    if (!item) return '…'
    const name = pickText(item.name_ja, item.name_en, lang).text
    return type === 'major' ? `${pickText(item.school.name_ja, item.school.name_en, lang).text} · ${name}` : name
  }

  return (
    <section
      aria-label={t('compare.tray', { count: ids.length, max: COMPARE_MAX })}
      className="card mb-4 flex flex-wrap items-center gap-3 border-brand-300 p-3"
    >
      <p className="text-sm font-bold">
        {t('compare.title')} <span className="text-brand-600">{ids.length} / {COMPARE_MAX}</span>
      </p>
      <ul className="flex flex-1 flex-wrap gap-2">
        {ids.map((id) => (
          <li key={id} className="flex max-w-60 items-center gap-1 rounded-full bg-brand-50 py-1 pl-3 pr-1 text-sm font-medium text-brand-700">
            <span className="truncate">{label(id)}</span>
            <button
              type="button"
              onClick={() => save.mutate({ type, ids: ids.filter((i) => i !== id) })}
              aria-label={t('compare.remove', { name: label(id) })}
              className="grid size-6 shrink-0 place-items-center rounded-full hover:bg-white"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </li>
        ))}
        {Array.from({ length: COMPARE_MAX - ids.length }, (_, i) => (
          <li key={`empty-${i}`} className="rounded-full border border-dashed border-line px-3 py-1 text-sm text-muted">
            {t('compare.emptySlot')}
          </li>
        ))}
      </ul>
      {ids.length >= 2 ? (
        <Link to={`/compare?type=${type}`} className="btn-primary">
          {t('compare.now')} <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      ) : (
        <p className="text-sm text-muted">{t('compare.addOneMore')}</p>
      )}
    </section>
  )
}
