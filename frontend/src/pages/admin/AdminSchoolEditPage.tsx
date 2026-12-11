import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, X } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'

import { api } from '@/lib/api'
import type { AdminSchool, CampusRow } from '@/lib/admin'
import { SCHOOL_SECTIONS, type FormValues } from '@/lib/adminFields'
import { type SchoolCard, useMeta } from '@/lib/catalog'
import { errorMessage } from '@/lib/errors'
import { formatDate, pickText } from '@/lib/format'
import { SchoolResultCard } from '@/pages/schools/SchoolResultCard'

import {
  AdminPage,
  EditorHeader,
  HowSavingWorks,
  NoticeBar,
  PendingChip,
  RecordActions,
  StatusChip,
} from './AdminBits'
import { AdminForm } from './AdminForm'
import { LoadRecord } from './LoadRecord'
import { useRecordEditor } from './useRecordEditor'

/** /admin/schools/new and /admin/schools/:schoolId (design p.15) */
export function AdminSchoolEditPage() {
  const { schoolId } = useParams()
  const id = schoolId ? Number(schoolId) : null
  return (
    <LoadRecord<AdminSchool> kind="schools" id={id}>
      {(record) => <SchoolEditor key={record?.id ?? 'new'} record={record} />}
    </LoadRecord>
  )
}

function SchoolEditor({ record }: { record: AdminSchool | null }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  const navigate = useNavigate()
  const meta = useMeta()
  const editor = useRecordEditor({
    sections: SCHOOL_SECTIONS,
    kind: 'schools',
    record,
    createUrl: '/admin/schools',
    onCreated: (created) => navigate(`/admin/schools/${created.id}`, { replace: true }),
  })

  const title = record ? pickText(record.name_ja, record.name_en, lang).text : t('admin.newSchool')

  return (
    <AdminPage>
      <EditorHeader
        backTo="/admin/schools"
        backLabel={t('admin.nav.schools')}
        title={title}
        status={record?.status}
        isNew={editor.isNew}
        isDraft={editor.isDraft}
        dirtyCount={editor.dirty.length}
        saving={editor.saving}
        onSave={editor.save}
      />
      {record && <RecordActions kind="schools" record={record} withChildren />}
      <NoticeBar notice={editor.notice} />

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <AdminForm
            sections={SCHOOL_SECTIONS}
            values={editor.values}
            onChange={editor.setValue}
            errors={editor.errors}
            pending={record?.pending}
            context={{ meta: meta.data }}
          />
          {record && (
            <>
              <CampusesCard school={record} />
              <MajorsCard school={record} />
              <EventsCard school={record} />
            </>
          )}
        </div>

        <aside className="space-y-4 xl:sticky xl:top-6 xl:self-start">
          <div>
            <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">{t('admin.livePreview')}</h2>
            {/* The real search card, filled from the form as you type (not clickable here). */}
            <div className="pointer-events-none" aria-hidden="true">
              <SchoolResultCard school={previewCard(editor.values, record)} meta={meta.data} />
            </div>
          </div>
          <HowSavingWorks isNew={editor.isNew} isDraft={editor.isDraft} />
        </aside>
      </div>
    </AdminPage>
  )
}

/** Form values -> the shape the public search card needs. */
function previewCard(values: FormValues, record: AdminSchool | null): SchoolCard {
  const text = (name: string) => (values[name] as string) || null
  return {
    id: record?.id ?? 0,
    slug: text('slug') ?? 'preview',
    type: (text('type') ?? 'university') as SchoolCard['type'],
    name_ja: text('name_ja') ?? '学校名',
    name_en: text('name_en'),
    ownership: (text('ownership') ?? 'private') as SchoolCard['ownership'],
    prefecture: text('prefecture') ?? '',
    city_ja: text('city_ja'),
    city_en: text('city_en'),
    has_english_program: values.has_english_program === true,
    has_dormitory: values.has_dormitory === true,
    emblem_url: text('emblem_url'),
    majors_count: record?.majors.length ?? 0,
    tuition_min: null,
    next_deadline: null,
    next_open_campus: null,
    jlpt_easiest: null,
    eju_required: values.eju_required === true ? true : null,
    last_verified_at: record?.last_verified_at ?? null,
    source_url: null,
  }
}

/** Campus chips with ×, and a box to add one. Saved straight away (no review). */
function CampusesCard({ school }: { school: AdminSchool }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  const queryClient = useQueryClient()
  const [nameJa, setNameJa] = useState('')
  const [nameEn, setNameEn] = useState('')
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin', 'schools', school.id] })

  const add = useMutation({
    mutationFn: () =>
      api.post<CampusRow>(`/admin/schools/${school.id}/campuses`, { name_ja: nameJa, name_en: nameEn }),
    onSuccess: () => {
      setNameJa('')
      setNameEn('')
      void refresh()
    },
  })
  const remove = useMutation({
    mutationFn: (id: number) => api.delete(`/admin/campuses/${id}`),
    onSuccess: () => void refresh(),
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    if (nameJa.trim()) add.mutate()
  }

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="campuses">
      <h2 id="campuses" className="text-lg font-bold">
        {t('schoolDetail.campuses')}
      </h2>
      <p className="mt-1 text-xs text-muted">{t('admin.campusesNote')}</p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {school.campuses.map((c) => {
          const name = pickText(c.name_ja, c.name_en, lang).text
          return (
            <li key={c.id} className="flex items-center gap-1 rounded-full bg-page py-1 pl-3 pr-1 text-sm">
              {name}
              <button
                type="button"
                className="rounded-full p-1 hover:bg-white"
                aria-label={t('admin.removeCampus', { name })}
                onClick={() => {
                  if (window.confirm(t('admin.confirmRemoveCampus', { name }))) remove.mutate(c.id)
                }}
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </li>
          )
        })}
      </ul>
      <form onSubmit={submit} className="mt-4 flex flex-wrap gap-2">
        <input
          value={nameJa}
          onChange={(e) => setNameJa(e.target.value)}
          placeholder={t('admin.campusNameJa')}
          aria-label={t('admin.campusNameJa')}
          className="min-w-40 flex-1 rounded-xl border border-line px-3 py-2 text-sm"
        />
        <input
          value={nameEn}
          onChange={(e) => setNameEn(e.target.value)}
          placeholder={t('admin.campusNameEn')}
          aria-label={t('admin.campusNameEn')}
          className="min-w-40 flex-1 rounded-xl border border-line px-3 py-2 text-sm"
        />
        <button type="submit" className="btn-outline" disabled={!nameJa.trim() || add.isPending}>
          <Plus className="size-4" aria-hidden="true" /> {t('admin.addCampus')}
        </button>
      </form>
      {(add.isError || remove.isError) && (
        <p className="mt-2 text-sm text-coral-800">{errorMessage(add.error ?? remove.error, t)}</p>
      )}
    </section>
  )
}

const th = 'px-3 py-2 text-left text-xs font-bold uppercase tracking-wider text-muted'

function MajorsCard({ school }: { school: AdminSchool }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  return (
    <section className="card p-5 sm:p-6" aria-labelledby="majors">
      <div className="flex items-center justify-between gap-3">
        <h2 id="majors" className="text-lg font-bold">
          {t('schoolDetail.majors')} ({school.majors.length})
        </h2>
        <Link to={`/admin/majors/new?school=${school.id}`} className="btn-primary">
          <Plus className="size-4" aria-hidden="true" /> {t('admin.addMajor')}
        </Link>
      </div>
      {school.majors.length > 0 && (
        <table className="mt-4 w-full text-sm">
          <thead className="border-b border-line">
            <tr>
              <th className={th}>{t('admin.col.major')}</th>
              <th className={th}>{t('admin.col.campus')}</th>
              <th className={th}>{t('admin.col.status')}</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {school.majors.map((m) => (
              <tr key={m.id} className="border-b border-line last:border-0">
                <td className="px-3 py-2.5 font-semibold">{pickText(m.name_ja, m.name_en, lang).text}</td>
                <td className="px-3 py-2.5">{m.campus ? pickText(m.campus.name_ja, m.campus.name_en, lang).text : '–'}</td>
                <td className="px-3 py-2.5">
                  <div className="flex flex-wrap gap-1">
                    <StatusChip status={m.status} />
                    <PendingChip count={m.pending_count} />
                  </div>
                </td>
                <td className="px-3 py-2.5 text-right">
                  <Link to={`/admin/majors/${m.id}`} className="font-semibold text-brand-600 hover:underline">
                    {t('admin.edit')}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

function EventsCard({ school }: { school: AdminSchool }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  return (
    <section className="card p-5 sm:p-6" aria-labelledby="events">
      <div className="flex items-center justify-between gap-3">
        <h2 id="events" className="text-lg font-bold">
          {t('admin.events')} ({school.events.length})
        </h2>
        <Link to={`/admin/events/new?school=${school.id}`} className="btn-outline">
          <Plus className="size-4" aria-hidden="true" /> {t('admin.addEvent')}
        </Link>
      </div>
      {school.events.length > 0 && (
        <ul className="mt-4 divide-y divide-line text-sm">
          {school.events.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <span>
                <span className="font-semibold">{pickText(e.title_ja, e.title_en, lang).text}</span>
                <span className="ml-2 text-muted">{formatDate(e.start_at, lang)}</span>
              </span>
              <span className="flex items-center gap-2">
                <StatusChip status={e.status} />
                <PendingChip count={e.pending_count} />
                <Link to={`/admin/events/${e.id}`} className="font-semibold text-brand-600 hover:underline">
                  {t('admin.edit')}
                </Link>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
