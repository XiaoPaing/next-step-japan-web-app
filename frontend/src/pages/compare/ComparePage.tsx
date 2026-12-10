import { ArrowLeft, Columns2, X } from 'lucide-react'
import { useState } from 'react'
import { type TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'

import { Alert } from '@/components/form/Alert'
import type { Language } from '@/i18n'
import { type Meta, useMeta } from '@/lib/catalog'
import {
  COMPARE_MAX,
  type CompareItem,
  type CompareType,
  useCompare,
  useCompareLists,
  useSaveCompare,
} from '@/lib/compare'
import { errorMessage } from '@/lib/errors'
import { formatDate, formatNumber, formatYen, pickText } from '@/lib/format'
import { prefectureName, TYPE_MARK } from '@/lib/schoolDisplay'

interface Row {
  key: string
  label: string
  value: (item: CompareItem) => string | null
}

/** The rows of the table: the same for every column (HLD F2 step 5). null -> "No data". */
function rowsFor(type: CompareType, t: TFunction, lang: Language, meta?: Meta): Row[] {
  const yen = (n: number | null | undefined) => (n == null ? null : formatYen(n, lang))
  const date = (d: string | null) => (d ? formatDate(d, lang) : null)
  const yesNo = (b: boolean | undefined) => (b === undefined ? null : b ? t('common.yes') : t('common.no'))
  const location = (i: CompareItem) =>
    [pickText(i.school.city_ja, i.school.city_en, lang).text, prefectureName(i.school.prefecture, meta, lang)]
      .filter(Boolean)
      .join(', ')
  const common = {
    examTypes: { key: 'examTypes', label: t('major.examTypes'), value: (i: CompareItem) => i.exam_types.map((e) => t(`examType.${e}`)).join(' · ') || null },
    location: { key: 'location', label: t('compare.row.location'), value: location },
    jlpt: { key: 'jlpt', label: t('compare.row.jlpt'), value: (i: CompareItem) => i.jlpt_easiest },
    eju: { key: 'eju', label: 'EJU', value: (i: CompareItem) => (i.eju ? t(`compare.eju.${i.eju}`) : null) },
    deadline: { key: 'deadline', label: t('compare.row.deadline'), value: (i: CompareItem) => date(i.next_deadline) },
    openCampus: {
      key: 'openCampus',
      label: t('compare.row.openCampus'),
      value: (i: CompareItem) =>
        i.next_open_campus
          ? `${formatDate(i.next_open_campus.start_at, lang)} · ${i.next_open_campus.is_online ? t('event.online') : t('compare.onCampus')}`
          : null,
    },
    checked: { key: 'checked', label: t('common.lastChecked'), value: (i: CompareItem) => date(i.last_verified_at) },
  }

  if (type === 'major') {
    return [
      { key: 'tuition', label: t('major.tuition'), value: (i) => yen(i.tuition) },
      { key: 'entranceFee', label: t('major.entranceFee'), value: (i) => yen(i.entrance_fee) },
      common.examTypes,
      { key: 'capacity', label: t('major.capacity'), value: (i) => (i.capacity == null ? null : formatNumber(i.capacity, lang)) },
      { key: 'quota', label: t('major.intlQuota'), value: (i) => (i.intl_quota == null ? null : t('major.seats', { count: i.intl_quota })) },
      common.location,
      common.jlpt,
      common.eju,
      common.deadline,
      common.openCampus,
      common.checked,
    ]
  }
  return [
    { key: 'tuition', label: t('compare.row.tuitionFrom'), value: (i) => yen(i.tuition) },
    { key: 'majors', label: t('schoolDetail.majors'), value: (i) => (i.majors_count ? formatNumber(i.majors_count, lang) : null) },
    common.examTypes,
    common.location,
    { key: 'ownership', label: t('compare.row.ownership'), value: (i) => t(`ownership.${i.school.ownership}`) },
    common.jlpt,
    common.eju,
    common.deadline,
    common.openCampus,
    { key: 'english', label: t('schools.englishProgram'), value: (i) => yesNo(i.has_english_program) },
    { key: 'dormitory', label: t('schoolDetail.dormitory'), value: (i) => yesNo(i.has_dormitory) },
    common.checked,
  ]
}

/** Compare page (design p.9). */
export function ComparePage() {
  const { t, i18n } = useTranslation()
  const lang: Language = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  const [params, setParams] = useSearchParams()
  const lists = useCompareLists()
  const meta = useMeta()
  const save = useSaveCompare()
  const [highlight, setHighlight] = useState(true)

  // Majors first (like the design), unless only schools were picked.
  const fromUrl = params.get('type')
  const type: CompareType =
    fromUrl === 'school' || fromUrl === 'major'
      ? fromUrl
      : lists.data && lists.data.major.length === 0 && lists.data.school.length > 0
        ? 'school'
        : 'major'
  const ids = lists.data?.[type] ?? []
  const table = useCompare(type, ids)
  const items = ids.length ? (table.data?.items ?? []) : []
  const rows = rowsFor(type, t, lang, meta.data)

  return (
    <div className="container-page py-8 lg:py-10">
      <Link to="/schools" className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" /> {t('compare.back')}
      </Link>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl sm:text-4xl">{t(`compare.heading.${type}`)}</h1>
          <p className="mt-1 text-muted">{t('compare.subtitle', { max: COMPARE_MAX })}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-xl border border-line bg-white p-1" role="tablist" aria-label={t('compare.title')}>
            {(['major', 'school'] as const).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={type === key}
                onClick={() => setParams({ type: key }, { replace: true })}
                className={`rounded-lg px-4 py-1.5 text-sm font-semibold ${type === key ? 'bg-brand-600 text-white' : 'text-muted hover:text-ink'}`}
              >
                {t(`compare.tab.${key}`)}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-pressed={highlight}
            onClick={() => setHighlight((h) => !h)}
            className={`rounded-xl border px-4 py-2 text-sm font-semibold ${highlight ? 'border-coral-500 bg-coral-100 text-ink' : 'border-line bg-white text-muted'}`}
          >
            {t('compare.highlight')}
          </button>
        </div>
      </div>

      {table.isError && (
        <div className="mt-6">
          <Alert tone="error">{errorMessage(table.error, t)}</Alert>
        </div>
      )}
      {table.data && table.data.missing.length > 0 && (
        <p className="mt-4 rounded-xl bg-page p-3 text-sm text-muted">{t('compare.missing')}</p>
      )}

      {lists.isPending || (ids.length > 0 && table.isPending) ? (
        <p className="py-16 text-center text-muted">{t('common.loading')}</p>
      ) : items.length === 0 ? (
        <div className="card mt-6 p-10 text-center">
          <Columns2 className="mx-auto size-10 text-brand-600" aria-hidden="true" />
          <p className="mt-3 font-bold">{t('compare.empty')}</p>
          <p className="mt-1 text-sm text-muted">{t(`compare.emptyHint.${type}`)}</p>
          <Link to="/schools" className="btn-primary mt-5">
            {t('nav.schools')}
          </Link>
        </div>
      ) : (
        <>
          <p className="mt-6 text-sm text-muted">{t('compare.selected', { count: items.length, max: COMPARE_MAX })}</p>
          <div className="card relative mt-2 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <caption className="sr-only">{t(`compare.heading.${type}`)}</caption>
              <thead>
                <tr className="border-b border-line">
                  <td className="w-44 p-4" />
                  {items.map((item) => {
                    const name = pickText(item.name_ja, item.name_en, lang).text
                    const school = pickText(item.school.name_ja, item.school.name_en, lang).text
                    const title = type === 'major' ? `${school} · ${name}` : name
                    const sub =
                      type === 'major'
                        ? `${prefectureName(item.school.prefecture, meta.data, lang)} · ${t(`schoolType.${item.school.type}`)}`
                        : `${prefectureName(item.school.prefecture, meta.data, lang)} · ${t(`ownership.${item.school.ownership}`)}`
                    return (
                      <th key={item.id} scope="col" className="p-4 text-left align-top font-normal">
                        <div className="flex items-start gap-3">
                          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 font-bold text-brand-600" aria-hidden="true">
                            {TYPE_MARK[item.school.type]}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="font-bold leading-snug">{title}</p>
                            <p className="text-xs text-muted">{sub}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => save.mutate({ type, ids: ids.filter((i) => i !== item.id) })}
                            aria-label={t('compare.remove', { name: title })}
                            className="grid size-7 shrink-0 place-items-center rounded-lg text-muted hover:bg-page hover:text-ink"
                          >
                            <X className="size-4" aria-hidden="true" />
                          </button>
                        </div>
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const values = items.map((item) => row.value(item))
                  const differs = items.length > 1 && new Set(values.map((v) => v ?? '')).size > 1
                  return (
                    <tr key={row.key} className={`border-b border-line last:border-0 ${differs && highlight ? 'bg-coral-100/40' : ''}`}>
                      <th scope="row" className="p-4 text-left align-top font-semibold">
                        {row.label}
                        {differs && <span className="chip ml-2 bg-coral-100 text-[10px] text-coral-800">{t('compare.differs')}</span>}
                      </th>
                      {values.map((value, i) => (
                        <td key={items[i].id} className={`p-4 align-top ${value === null ? 'text-muted' : 'font-medium'}`}>
                          {value ?? t('common.noData')}
                        </td>
                      ))}
                    </tr>
                  )
                })}
                <tr>
                  <td />
                  {items.map((item) => (
                    <td key={item.id} className="p-4">
                      <Link
                        to={type === 'major' ? `/schools/${item.school.slug}?major=${item.id}` : `/schools/${item.school.slug}`}
                        aria-label={t('compare.detailsFor', { name: pickText(item.name_ja, item.name_en, lang).text })}
                        className="btn-outline w-full"
                      >
                        {t('compare.details')}
                      </Link>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-muted">{t('compare.note')}</p>
        </>
      )}
    </div>
  )
}
