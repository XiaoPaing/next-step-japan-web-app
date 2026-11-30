import { Clock } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { CampusRow, SchoolListRow } from '@/lib/admin'
import type { FieldDef, FormValue, FormValues, Section } from '@/lib/adminFields'
import type { Meta } from '@/lib/catalog'
import { pickText } from '@/lib/format'

export interface FormContext {
  meta?: Meta
  campuses?: CampusRow[]
  schools?: SchoolListRow[]
}

interface Props {
  sections: Section[]
  values: FormValues
  onChange: (name: string, value: FormValue) => void
  errors: Record<string, string>
  pending?: Record<string, unknown>
  context: FormContext
}

/** Draws any admin form from its list of fields (lib/adminFields.ts). */
export function AdminForm({ sections, values, onChange, errors, pending = {}, context }: Props) {
  const { t } = useTranslation()
  return (
    <div className="space-y-6">
      {sections.map((section, index) => (
        <section key={section.titleKey} className="card p-5 sm:p-6" aria-labelledby={`section-${index}`}>
          <h2 id={`section-${index}`} className="text-lg font-bold">
            {index + 1} · {t(section.titleKey)}
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {section.fields.map((field) => (
              <div key={field.name} className={field.half ? '' : 'sm:col-span-2'}>
                <FieldInput
                  field={field}
                  value={values[field.name]}
                  onChange={(v) => onChange(field.name, v)}
                  error={errors[field.name]}
                  context={context}
                />
                {field.name in pending && (
                  <PendingNote field={field} value={pending[field.name]} context={context} />
                )}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

/** "Waiting for review: ¥1,400,000" under a field with an unreviewed change. */
function PendingNote({ field, value, context }: { field: FieldDef; value: unknown; context: FormContext }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'

  const label = (code: string) => (field.optionLabel ? t(`${field.optionLabel}.${code}`) : code)
  let text: string
  if (value === null || value === '' || (Array.isArray(value) && value.length === 0)) {
    text = t('admin.empty')
  } else if (typeof value === 'boolean') {
    text = value ? t('common.yes') : t('common.no')
  } else if (field.type === 'schools' && Array.isArray(value)) {
    text = value
      .map((id) => context.schools?.find((s) => s.id === id))
      .map((s) => (s ? pickText(s.name_ja, s.name_en, lang).text : '?'))
      .join(', ')
  } else if (field.type === 'campus') {
    const campus = context.campuses?.find((c) => c.id === value)
    text = campus ? pickText(campus.name_ja, campus.name_en, lang).text : String(value)
  } else if (Array.isArray(value)) {
    text = value.map((v) => label(String(v))).join(', ')
  } else {
    text = field.type === 'select' ? label(String(value)) : String(value)
  }

  return (
    <p className="mt-1.5 flex items-start gap-1.5 rounded-lg bg-coral-50 px-2.5 py-1.5 text-xs text-ink">
      <Clock className="mt-0.5 size-3.5 shrink-0 text-coral-600" aria-hidden="true" />
      <span>
        <strong>{t('admin.waitingForReview')}:</strong> {text}
      </span>
    </p>
  )
}

const inputClass = (error?: string) =>
  'w-full rounded-xl border bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 ' +
  (error ? 'border-coral-500' : 'border-line')

function FieldInput({
  field,
  value,
  onChange,
  error,
  context,
}: {
  field: FieldDef
  value: FormValue
  onChange: (value: FormValue) => void
  error?: string
  context: FormContext
}) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  const id = useId()
  const label = (
    <>
      {t(`adminField.${field.name}`)}
      {field.required && <span className="text-coral-600"> *</span>}
    </>
  )
  const describedBy = error ? `${id}-error` : field.hintKey ? `${id}-hint` : undefined
  const below = error ? (
    <p id={`${id}-error`} className="mt-1 text-xs text-coral-600">
      {error}
    </p>
  ) : field.hintKey ? (
    <p id={`${id}-hint`} className="mt-1 text-xs text-muted">
      {t(field.hintKey)}
    </p>
  ) : null

  if (field.type === 'checkbox') {
    return (
      <label className="flex h-full cursor-pointer items-center gap-3 rounded-xl border border-line bg-white px-3 py-2.5 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-brand-600"
          checked={value === true}
          onChange={(e) => onChange(e.target.checked)}
        />
        {label}
      </label>
    )
  }

  if (field.type === 'codes') {
    const chosen = value as string[]
    return (
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold">{label}</legend>
        <div className="flex flex-wrap gap-2">
          {(field.options ?? []).map((code) => {
            const on = chosen.includes(code)
            return (
              <label
                key={code}
                className={
                  'flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm ' +
                  (on ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-line bg-white')
                }
              >
                <input
                  type="checkbox"
                  className="size-3.5 accent-brand-600"
                  checked={on}
                  onChange={() => onChange(on ? chosen.filter((c) => c !== code) : [...chosen, code])}
                />
                {t(`${field.optionLabel}.${code}`)}
              </label>
            )
          })}
        </div>
        {below}
      </fieldset>
    )
  }

  if (field.type === 'schools') {
    return <SchoolPicker label={label} value={value as string[]} onChange={onChange} schools={context.schools ?? []} />
  }

  let control: React.ReactNode
  if (field.type === 'textarea') {
    control = (
      <textarea
        id={id}
        rows={3}
        value={value as string}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={inputClass(error)}
      />
    )
  } else if (field.type === 'select' || field.type === 'jlpt' || field.type === 'campus') {
    let options: { value: string; label: string }[]
    if (field.type === 'jlpt') {
      options = ['N1', 'N2', 'N3', 'N4', 'N5'].map((l) => ({ value: l, label: l }))
    } else if (field.type === 'campus') {
      options = (context.campuses ?? []).map((c) => ({
        value: String(c.id),
        label: pickText(c.name_ja, c.name_en, lang).text,
      }))
    } else if (field.metaOptions === 'prefectures') {
      options = (context.meta?.prefectures ?? []).map((p) => ({
        value: p.code,
        label: lang === 'ja' ? p.name_ja : p.name_en,
      }))
    } else {
      const codes = field.metaOptions ? (context.meta?.[field.metaOptions] ?? []) : (field.options ?? [])
      options = codes.map((code) => ({ value: code, label: t(`${field.optionLabel}.${code}`) }))
    }
    control = (
      <select
        id={id}
        value={value as string}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={inputClass(error)}
      >
        <option value="">{field.required ? t('admin.choose') : t('admin.none')}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    )
  } else {
    const type = {
      text: 'text',
      url: 'url',
      number: 'number',
      date: 'date',
      datetime: 'datetime-local',
      tags: 'text',
    }[field.type as string]
    control = (
      <input
        id={id}
        type={type}
        inputMode={field.type === 'number' ? 'numeric' : undefined}
        min={field.type === 'number' ? 0 : undefined}
        value={value as string}
        onChange={(e) => onChange(e.target.value)}
        placeholder={field.type === 'url' ? 'https://' : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={inputClass(error)}
      />
    )
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      {control}
      {below}
    </div>
  )
}

/** Choose several schools, with a search box (for scholarships). */
function SchoolPicker({
  label,
  value,
  onChange,
  schools,
}: {
  label: React.ReactNode
  value: string[]
  onChange: (value: FormValue) => void
  schools: SchoolListRow[]
}) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  const [filter, setFilter] = useState('')
  const shown = schools.filter((s) =>
    `${s.name_ja} ${s.name_en ?? ''} ${s.slug}`.toLowerCase().includes(filter.trim().toLowerCase()),
  )

  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold">{label}</legend>
      <input
        type="search"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        placeholder={t('admin.filterSchools')}
        aria-label={t('admin.filterSchools')}
        className={`${inputClass()} mb-2`}
      />
      <div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-line bg-white p-2">
        {shown.map((s) => {
          const on = value.includes(String(s.id))
          return (
            <label key={s.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-page">
              <input
                type="checkbox"
                className="size-4 accent-brand-600"
                checked={on}
                onChange={() =>
                  onChange(on ? value.filter((v) => v !== String(s.id)) : [...value, String(s.id)])
                }
              />
              {pickText(s.name_ja, s.name_en, lang).text}
            </label>
          )
        })}
      </div>
      <p className="mt-1 text-xs text-muted">{t('admin.selectedCount', { count: value.length })}</p>
    </fieldset>
  )
}
