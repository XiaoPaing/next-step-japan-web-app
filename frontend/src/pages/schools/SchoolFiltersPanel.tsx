import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { Meta, SchoolFilters } from '@/lib/catalog'
import { formatYen } from '@/lib/format'

/** Fields shown as chips straight away (design p.6); the rest are behind "More fields". */
const MAIN_FIELDS = ['it', 'business', 'design', 'japanese']
const JLPT_LEVELS = ['N3', 'N2', 'N1']
const TUITION_STEP = 50_000
const TUITION_SLIDER_MAX = 2_000_000

interface Props {
  filters: SchoolFilters
  meta?: Meta
  onChange: (patch: Partial<SchoolFilters>) => void
  onReset: () => void
}

function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
}

const sectionTitle = 'mb-2 text-xs font-bold uppercase tracking-wider text-muted'

/** The filter sidebar (design p.6). Every change updates the URL right away. */
export function SchoolFiltersPanel({ filters, meta, onChange, onReset }: Props) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  const [showAllFields, setShowAllFields] = useState(false)

  const fields = showAllFields ? (meta?.fields ?? MAIN_FIELDS) : MAIN_FIELDS
  // The place menu picks ONE region or prefecture (the URL could hold more).
  const placeValue = filters.prefecture[0]
    ? `pref:${filters.prefecture[0]}`
    : filters.region[0]
      ? `region:${filters.region[0]}`
      : ''

  function choosePlace(value: string) {
    const [kind, code] = value.split(':')
    onChange({
      prefecture: kind === 'pref' ? [code] : [],
      region: kind === 'region' ? [code] : [],
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">{t('schools.filters')}</h2>
        <button type="button" onClick={onReset} className="text-sm font-semibold text-brand-600 hover:underline">
          {t('schools.reset')}
        </button>
      </div>

      <fieldset>
        <legend className={sectionTitle}>{t('schools.schoolType')}</legend>
        <div className="space-y-2">
          {(meta?.school_types ?? []).map((type) => (
            <label key={type} className="flex cursor-pointer items-center gap-3 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-brand-600"
                checked={filters.type.includes(type)}
                onChange={() => onChange({ type: toggle(filters.type, type) })}
              />
              {t(`schoolType.${type}`)}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="place" className={`block ${sectionTitle}`}>
          {t('schools.region')}
        </label>
        <select
          id="place"
          value={placeValue}
          onChange={(e) => choosePlace(e.target.value)}
          className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm"
        >
          <option value="">{t('schools.anywhere')}</option>
          {(meta?.regions ?? []).map((region) => (
            <optgroup key={region} label={t(`region.${region}`)}>
              <option value={`region:${region}`}>
                {t('schools.allOfRegion', { region: t(`region.${region}`) })}
              </option>
              {meta?.prefectures
                .filter((p) => p.region === region)
                .map((p) => (
                  <option key={p.code} value={`pref:${p.code}`}>
                    {lang === 'ja' ? p.name_ja : p.name_en}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </div>

      <fieldset>
        <legend className={sectionTitle}>{t('schools.field')}</legend>
        <div className="flex flex-wrap gap-2">
          {fields.map((field) => {
            const active = filters.field.includes(field)
            return (
              <button
                key={field}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ field: toggle(filters.field, field) })}
                className={
                  'rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ' +
                  (active
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'border-line bg-white hover:border-brand-200')
                }
              >
                {t(`field.${field}`)}
              </button>
            )
          })}
        </div>
        <button
          type="button"
          onClick={() => setShowAllFields((v) => !v)}
          className="mt-2 text-sm font-medium text-brand-600 hover:underline"
        >
          {showAllFields ? t('schools.fewerFields') : t('schools.moreFields')}
        </button>
      </fieldset>

      <fieldset>
        <legend className={sectionTitle}>{t('schools.jlpt')}</legend>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-page p-1">
          {JLPT_LEVELS.map((level) => {
            const active = filters.jlpt === level
            return (
              <button
                key={level}
                type="button"
                aria-pressed={active}
                // Tap the chosen level again to clear it.
                onClick={() => onChange({ jlpt: active ? '' : level })}
                className={
                  'rounded-lg py-2 text-sm font-semibold transition-colors ' +
                  (active ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink')
                }
              >
                {level}
              </button>
            )
          })}
        </div>
        <p className="mt-1.5 text-xs text-muted">{t('schools.jlptHint')}</p>
      </fieldset>

      {/* key: when the URL value changes (e.g. Reset), the slider starts again from it. */}
      <TuitionSlider
        key={filters.tuition_max}
        value={filters.tuition_max}
        lang={lang}
        onCommit={(value) => onChange({ tuition_max: value })}
      />

      <label className="flex cursor-pointer items-center justify-between gap-3 text-sm font-medium">
        {t('schools.noEjuOnly')}
        <input
          type="checkbox"
          className="size-4 accent-brand-600"
          checked={filters.no_eju}
          onChange={(e) => onChange({ no_eju: e.target.checked })}
        />
      </label>
    </div>
  )
}

/** Max tuition per year. Updates the search when you let go, not on every step. */
function TuitionSlider({
  value,
  lang,
  onCommit,
}: {
  value: string
  lang: 'en' | 'ja'
  onCommit: (value: string) => void
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState(value ? Number(value) : TUITION_SLIDER_MAX)
  const isAny = draft >= TUITION_SLIDER_MAX

  function commit() {
    const next = isAny ? '' : String(draft)
    if (next !== value) onCommit(next)
  }

  return (
    <div>
      <label htmlFor="tuition" className={`block ${sectionTitle}`}>
        {t('schools.tuitionMax')}
      </label>
      <input
        id="tuition"
        type="range"
        min={0}
        max={TUITION_SLIDER_MAX}
        step={TUITION_STEP}
        value={draft}
        onChange={(e) => setDraft(Number(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
        aria-valuetext={isAny ? t('schools.any') : formatYen(draft, lang)}
        className="w-full accent-brand-600"
      />
      <div className="mt-1 flex justify-between text-xs text-muted">
        <span>{formatYen(0, lang)}</span>
        <span className="font-semibold text-ink">
          {isAny ? t('schools.any') : formatYen(draft, lang)}
        </span>
      </div>
    </div>
  )
}
