import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'

import {
  type AdminEvent,
  type AdminMajor,
  type AdminRecord,
  type AdminSchool,
  type SchoolListRow,
  useAdminList,
  useAdminRecord,
  useProposals,
} from '@/lib/admin'
import {
  ADMISSION_SECTIONS,
  EVENT_SECTIONS,
  MAJOR_SECTIONS,
  SCHOLARSHIP_SECTIONS,
} from '@/lib/adminFields'
import { useMeta } from '@/lib/catalog'
import { formatDate, pickText } from '@/lib/format'

import { AdminPage, EditorHeader, HowSavingWorks, NoticeBar, PendingChip, StatusChip } from './AdminBits'
import { AdminForm } from './AdminForm'
import { LoadRecord } from './LoadRecord'
import { useRecordEditor } from './useRecordEditor'

function useLang() {
  const { i18n } = useTranslation()
  return i18n.resolvedLanguage === 'ja' ? ('ja' as const) : ('en' as const)
}

const idParam = (value: string | undefined) => (value ? Number(value) : null)

// ---------- Major ----------

/** /admin/majors/new?school=1 and /admin/majors/:majorId */
export function AdminMajorEditPage() {
  const { majorId } = useParams()
  return (
    <LoadRecord<AdminMajor> kind="majors" id={idParam(majorId)}>
      {(record) => <MajorEditor key={record?.id ?? 'new'} record={record} />}
    </LoadRecord>
  )
}

function MajorEditor({ record }: { record: AdminMajor | null }) {
  const { t } = useTranslation()
  const lang = useLang()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const schoolId = record?.school.id ?? Number(params.get('school'))
  // A new major needs the school (for its name and campuses).
  const school = useAdminRecord<AdminSchool>('schools', record ? null : schoolId)
  const schoolRef = record?.school ?? school.data
  const editor = useRecordEditor({
    sections: MAJOR_SECTIONS,
    kind: 'majors',
    record,
    createUrl: `/admin/schools/${schoolId}/majors`,
    onCreated: (created) => navigate(`/admin/majors/${created.id}`, { replace: true }),
  })

  const title = record ? pickText(record.name_ja as string, record.name_en as string | null, lang).text : t('admin.newMajor')

  return (
    <AdminPage>
      <EditorHeader
        backTo={`/admin/schools/${schoolId}`}
        backLabel={schoolRef ? pickText(schoolRef.name_ja, schoolRef.name_en, lang).text : t('admin.nav.schools')}
        title={title}
        status={record?.status}
        isNew={editor.isNew}
        isDraft={editor.isDraft}
        dirtyCount={editor.dirty.length}
        saving={editor.saving}
        onSave={editor.save}
      />
      <NoticeBar notice={editor.notice} />
      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_300px]">
        <div className="space-y-6">
          <AdminForm
            sections={MAJOR_SECTIONS}
            values={editor.values}
            onChange={editor.setValue}
            errors={editor.errors}
            pending={record?.pending}
            context={{ campuses: record?.campuses ?? school.data?.campuses ?? [] }}
          />
          {record && <AdmissionsCard major={record} />}
        </div>
        <aside>
          <HowSavingWorks isNew={editor.isNew} isDraft={editor.isDraft} />
        </aside>
      </div>
    </AdminPage>
  )
}

function AdmissionsCard({ major }: { major: AdminMajor }) {
  const { t } = useTranslation()
  const lang = useLang()
  return (
    <section className="card p-5 sm:p-6" aria-labelledby="routes">
      <div className="flex items-center justify-between gap-3">
        <h2 id="routes" className="text-lg font-bold">
          {t('admin.admissionRoutes')} ({major.admissions.length})
        </h2>
        <Link to={`/admin/admissions/new?major=${major.id}`} className="btn-primary">
          <Plus className="size-4" aria-hidden="true" /> {t('admin.addRoute')}
        </Link>
      </div>
      {major.admissions.length > 0 && (
        <ul className="mt-4 divide-y divide-line text-sm">
          {major.admissions.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <span className="font-semibold">
                {a.year} · {pickText(a.name_ja, a.name_en, lang).text || t('admin.unnamedRoute')}
              </span>
              <span className="flex items-center gap-2">
                <StatusChip status={a.status} />
                <PendingChip count={Object.keys(a.pending).length} />
                <Link to={`/admin/admissions/${a.id}`} className="font-semibold text-brand-600 hover:underline">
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

// ---------- Admission route ----------

/** /admin/admissions/new?major=2 and /admin/admissions/:admissionId */
export function AdminAdmissionEditPage() {
  const { admissionId } = useParams()
  return (
    <LoadRecord<AdminRecord> kind="admissions" id={idParam(admissionId)}>
      {(record) => <AdmissionEditor key={record?.id ?? 'new'} record={record} />}
    </LoadRecord>
  )
}

function AdmissionEditor({ record }: { record: AdminRecord | null }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const majorId = (record?.major_id as number | undefined) ?? Number(params.get('major'))
  const editor = useRecordEditor({
    sections: ADMISSION_SECTIONS,
    kind: 'admissions',
    record,
    createUrl: `/admin/majors/${majorId}/admissions`,
    onCreated: () => navigate(`/admin/majors/${majorId}`, { replace: true }),
  })

  return (
    <AdminPage>
      <EditorHeader
        backTo={`/admin/majors/${majorId}`}
        backLabel={t('admin.backToMajor')}
        title={record ? `${t('admin.admissionRoute')} · ${record.year}` : t('admin.newRoute')}
        status={record?.status}
        isNew={editor.isNew}
        isDraft={editor.isDraft}
        dirtyCount={editor.dirty.length}
        saving={editor.saving}
        onSave={editor.save}
      />
      <NoticeBar notice={editor.notice} />
      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_300px]">
        <AdminForm
          sections={ADMISSION_SECTIONS}
          values={editor.values}
          onChange={editor.setValue}
          errors={editor.errors}
          pending={record?.pending}
          context={{}}
        />
        <aside>
          <HowSavingWorks isNew={editor.isNew} isDraft={editor.isDraft} />
        </aside>
      </div>
    </AdminPage>
  )
}

// ---------- Open campus event ----------

/** /admin/events/new?school=1 and /admin/events/:eventId */
export function AdminEventEditPage() {
  const { eventId } = useParams()
  return (
    <LoadRecord<AdminEvent> kind="events" id={idParam(eventId)}>
      {(record) => <EventEditor key={record?.id ?? 'new'} record={record} />}
    </LoadRecord>
  )
}

function EventEditor({ record }: { record: AdminEvent | null }) {
  const { t } = useTranslation()
  const lang = useLang()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const schoolId = record?.school.id ?? Number(params.get('school'))
  const school = useAdminRecord<AdminSchool>('schools', record ? null : schoolId)
  const schoolRef = record?.school ?? school.data
  const editor = useRecordEditor({
    sections: EVENT_SECTIONS,
    kind: 'events',
    record,
    createUrl: `/admin/schools/${schoolId}/events`,
    onCreated: (created) => navigate(`/admin/events/${created.id}`, { replace: true }),
  })

  return (
    <AdminPage>
      <EditorHeader
        backTo={`/admin/schools/${schoolId}`}
        backLabel={schoolRef ? pickText(schoolRef.name_ja, schoolRef.name_en, lang).text : t('admin.nav.schools')}
        title={record ? pickText(record.title_ja as string, record.title_en as string | null, lang).text : t('admin.newEvent')}
        status={record?.status}
        isNew={editor.isNew}
        isDraft={editor.isDraft}
        dirtyCount={editor.dirty.length}
        saving={editor.saving}
        onSave={editor.save}
      />
      <NoticeBar notice={editor.notice} />
      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_300px]">
        <AdminForm
          sections={EVENT_SECTIONS}
          values={editor.values}
          onChange={editor.setValue}
          errors={editor.errors}
          pending={record?.pending}
          context={{ campuses: record?.campuses ?? school.data?.campuses ?? [] }}
        />
        <aside>
          <HowSavingWorks isNew={editor.isNew} isDraft={editor.isDraft} />
        </aside>
      </div>
    </AdminPage>
  )
}

// ---------- Scholarship ----------

/** /admin/scholarships/new and /admin/scholarships/:scholarshipId */
export function AdminScholarshipEditPage() {
  const { scholarshipId } = useParams()
  return (
    <LoadRecord<AdminRecord> kind="scholarships" id={idParam(scholarshipId)}>
      {(record) => <ScholarshipEditor key={record?.id ?? 'new'} record={record} />}
    </LoadRecord>
  )
}

function ScholarshipEditor({ record }: { record: AdminRecord | null }) {
  const { t } = useTranslation()
  const lang = useLang()
  const navigate = useNavigate()
  const meta = useMeta()
  const schools = useAdminList<SchoolListRow>('schools', 'per_page=100')
  const editor = useRecordEditor({
    sections: SCHOLARSHIP_SECTIONS,
    kind: 'scholarships',
    record,
    createUrl: '/admin/scholarships',
    onCreated: (created) => navigate(`/admin/scholarships/${created.id}`, { replace: true }),
  })

  return (
    <AdminPage>
      <EditorHeader
        backTo="/admin/scholarships"
        backLabel={t('admin.nav.scholarships')}
        title={record ? pickText(record.name_ja as string, record.name_en as string | null, lang).text : t('admin.newScholarship')}
        status={record?.status}
        isNew={editor.isNew}
        isDraft={editor.isDraft}
        dirtyCount={editor.dirty.length}
        saving={editor.saving}
        onSave={editor.save}
      />
      <NoticeBar notice={editor.notice} />
      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_300px]">
        <AdminForm
          sections={SCHOLARSHIP_SECTIONS}
          values={editor.values}
          onChange={editor.setValue}
          errors={editor.errors}
          pending={record?.pending}
          context={{ meta: meta.data, schools: schools.data?.items ?? [] }}
        />
        <aside>
          <HowSavingWorks isNew={editor.isNew} isDraft={editor.isDraft} />
        </aside>
      </div>
    </AdminPage>
  )
}

// ---------- Review changes (read-only until step 1.9) ----------

export function AdminReviewPage() {
  const { t } = useTranslation()
  const lang = useLang()
  const proposals = useProposals()
  const items = proposals.data?.items ?? []
  const show = (value: unknown) =>
    value === null || value === '' ? t('admin.empty') : Array.isArray(value) ? value.join(', ') : String(value)

  return (
    <AdminPage>
      <h1 className="text-3xl">{t('admin.nav.review')}</h1>
      <p className="mt-2 text-muted">{t('placeholder.comingInStep', { step: '1.9' })}</p>
      {items.length === 0 && proposals.isSuccess ? (
        <p className="card mt-6 p-6 text-center text-muted">{t('admin.nothingWaiting')}</p>
      ) : (
        <div className="card mt-6 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-line">
              <tr>
                {['record', 'field', 'before', 'after', 'by'].map((col) => (
                  <th key={col} className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-muted">
                    {t(`admin.col.${col}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((p) => (
                <tr key={p.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3 font-semibold">{p.target_label}</td>
                  <td className="px-4 py-3">{t(`adminField.${p.field}`)}</td>
                  <td className="px-4 py-3 text-muted line-through">{show(p.old_value)}</td>
                  <td className="px-4 py-3 font-semibold">{show(p.new_value)}</td>
                  <td className="px-4 py-3 text-muted">
                    {p.created_by_name} · {formatDate(p.created_at, lang)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminPage>
  )
}
