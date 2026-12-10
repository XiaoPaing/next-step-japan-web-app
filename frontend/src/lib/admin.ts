/**
 * Admin data: talks to /api/v1/admin (admins only).
 *
 * Saving (HLD flow F7): a draft is saved directly; a published record is NOT
 * changed, the API creates change proposals for review instead (step 1.9).
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { api } from './api'
import type { JlptLevel, Page } from './types'

export type AdminKind = 'schools' | 'majors' | 'admissions' | 'events' | 'scholarships'
export type Status = 'draft' | 'published' | 'archived'

/** Every admin record: editable fields + these. */
export interface AdminRecord {
  id: number
  status: Status
  last_verified_at: string | null
  updated_at: string
  /** Unreviewed changes: { tuition_yearly: 1200000 } */
  pending: Record<string, unknown>
  [field: string]: unknown
}

export interface CampusRow {
  id: number
  name_ja: string
  name_en: string | null
  prefecture: string | null
  city_ja: string | null
  city_en: string | null
  sort_order?: number
}

export interface AdminSchool extends AdminRecord {
  slug: string
  type: string
  name_ja: string
  name_en: string | null
  prefecture: string
  campuses: CampusRow[]
  majors: {
    id: number
    code: string
    name_ja: string
    name_en: string | null
    campus: CampusRow | null
    status: Status
    pending_count: number
  }[]
  events: {
    id: number
    title_ja: string
    title_en: string | null
    start_at: string
    status: Status
    pending_count: number
  }[]
}

export interface SchoolRef {
  id: number
  slug: string
  name_ja: string
  name_en: string | null
}

export interface AdminMajor extends AdminRecord {
  school: SchoolRef
  campuses: CampusRow[]
  admissions: (AdminRecord & { year: number; name_ja: string | null; name_en: string | null })[]
}

export interface AdminEvent extends AdminRecord {
  school: SchoolRef
  campuses: CampusRow[]
}

export interface SaveResult {
  applied: boolean
  changed_fields: string[]
  change_set_id: string | null
}

export interface Summary {
  pending_proposals: number
  draft_schools: number
  draft_scholarships: number
  draft_hot_topics: number
  open_reports: number
}

export interface SchoolListRow {
  id: number
  slug: string
  type: string
  name_ja: string
  name_en: string | null
  prefecture: string
  status: Status
  majors_count: number
  pending_count: number
  last_verified_at: string | null
  updated_at: string
}

export interface ScholarshipListRow {
  id: number
  slug: string
  name_ja: string
  name_en: string | null
  provider_type: string
  status: Status
  pending_count: number
  application_end: string | null
  updated_at: string
}

export interface ProposalRow {
  id: number
  change_set_id: string
  target_table: string
  target_id: number
  target_label: string
  field: string
  old_value: unknown
  new_value: unknown
  /** admin_edit, csv or crawler (found automatically) */
  source: string
  /** The official page where the new value can be checked */
  evidence_url: string | null
  /** Found automatically: the sentence on that page the value was read from */
  evidence_quote: string | null
  status: string
  created_by_name: string | null
  created_at: string
  /** The live value now (may differ from old_value if it changed since) */
  current_value: unknown
  reviewed_at: string | null
}

/** API path of one record, e.g. ('events', 5) -> "/admin/events/5" */
export function recordPath(kind: AdminKind, id: number): string {
  return `/admin/${kind}/${id}`
}

export function useAdminSummary() {
  return useQuery({
    queryKey: ['admin', 'summary'],
    queryFn: ({ signal }) => api.get<Summary>('/admin/summary', signal),
  })
}

export function useAdminRecord<T extends AdminRecord>(kind: AdminKind, id: number | null) {
  return useQuery({
    queryKey: ['admin', kind, id],
    queryFn: ({ signal }) => api.get<T>(recordPath(kind, id!), signal),
    enabled: id !== null,
  })
}

export function useAdminList<T>(kind: 'schools' | 'scholarships', query: string) {
  return useQuery({
    queryKey: ['admin', kind, 'list', query],
    queryFn: ({ signal }) => api.get<Page<T>>(`/admin/${kind}?${query}`, signal),
    placeholderData: keepPreviousData,
  })
}

export type ProposalStatus = 'pending' | 'approved' | 'rejected'

export function useProposals(status: ProposalStatus = 'pending') {
  return useQuery({
    queryKey: ['admin', 'proposals', status],
    queryFn: ({ signal }) => api.get<Page<ProposalRow>>(`/admin/proposals?status=${status}`, signal),
  })
}

// ---------- CSV import (step 1.10) ----------

export const IMPORT_KINDS = [
  'schools',
  'campuses',
  'majors',
  'admissions',
  'scholarships',
  'open_campus_events',
] as const
export type ImportKind = (typeof IMPORT_KINDS)[number]

export interface RowError {
  row: number
  column: string
  message: string
}

export interface ImportResult {
  dry_run: boolean
  job_id: number | null
  rows_total: number
  created: number
  updated: number
  proposed: number
  unchanged: number
  failed: number
  errors: RowError[]
}

export interface ImportJob {
  id: number
  target_table: ImportKind
  filename: string | null
  status: 'running' | 'succeeded' | 'failed'
  rows_total: number
  rows_ok: number
  rows_failed: number
  started_at: string
  finished_at: string | null
  started_by_name: string | null
  error_log: RowError[]
}

export type TemplateColumns = Record<ImportKind, { name: string; required: boolean }[]>

export function useImportColumns() {
  return useQuery({
    queryKey: ['admin', 'imports', 'columns'],
    queryFn: ({ signal }) => api.get<TemplateColumns>('/admin/imports/columns', signal),
    staleTime: Infinity,
  })
}

export function useImportHistory() {
  return useQuery({
    queryKey: ['admin', 'imports', 'history'],
    queryFn: ({ signal }) => api.get<ImportJob[]>('/admin/imports', signal),
  })
}

// ---------- Hot topics (step 3.3) ----------

export interface AdminTopicWord {
  id?: number
  word: string
  reading: string | null
  meaning_en: string | null
  jlpt_level: JlptLevel | null
}

export interface AdminHotTopic {
  id: number
  topic_date: string
  position: number
  title_ja: string
  summary_ja: string
  source_url: string
  status: 'draft' | 'published'
  published_at: string | null
  vocab: AdminTopicWord[]
}

export interface HotTopicDay {
  date: string
  /** Can the AI draft topics? (AI_PROVIDER=gemini with a key) */
  ai_enabled: boolean
  /** none / gemini (this server calls the AI) / github (GitHub Actions calls it) */
  ai_provider: 'none' | 'gemini' | 'github'
  /** github mode: the GitHub page where admins run the AI by hand */
  workflow_url: string | null
  topics: AdminHotTopic[]
}

export function useAdminHotTopics(date: string) {
  return useQuery({
    queryKey: ['admin', 'hot-topics', date],
    queryFn: ({ signal }) => api.get<HotTopicDay>(`/admin/hot-topics?date=${date}`, signal),
  })
}

// ---------- Reports and users (step 3.4) ----------

export interface CommentReport {
  id: number
  reason: string
  created_at: string
  reporter_name: string | null
  status: 'open' | 'resolved'
  action: 'hidden' | 'deleted' | 'dismissed' | null
}

export interface ReportedComment {
  id: number
  body: string
  status: 'visible' | 'hidden' | 'deleted'
  created_at: string
  author_id: number | null
  author_name: string | null
  target_type: 'school' | 'major'
  target_id: number
  /** "港国際大学 / 情報科学科" */
  target_name: string
  /** where the comment is on the site, e.g. "/schools/12?major=3" */
  target_path: string
  reports: CommentReport[]
}

export type ModerationAction = 'hide' | 'delete' | 'dismiss' | 'restore'

export function useAdminReports(status: 'open' | 'resolved') {
  return useQuery({
    queryKey: ['admin', 'reports', status],
    queryFn: ({ signal }) => api.get<ReportedComment[]>(`/admin/reports?status=${status}`, signal),
  })
}

export interface AdminUserRow {
  id: number
  email: string
  display_name: string
  role: 'student' | 'admin'
  is_active: boolean
  email_verified: boolean
  created_at: string
  last_login_at: string | null
}

export function useAdminUsers(query: string) {
  return useQuery({
    queryKey: ['admin', 'users', query],
    queryFn: ({ signal }) => api.get<Page<AdminUserRow>>(`/admin/users?${query}`, signal),
    placeholderData: keepPreviousData,
  })
}

// ---------- Dashboard (step 3.5) ----------

export type JobName = 'daily_reminders' | 'hot_topics' | 'publish_hot_topics'
export type StaleKind = 'schools' | 'majors' | 'admissions' | 'events' | 'scholarships'

export interface AdminStats {
  users: { total: number; active: number; admins: number; verified: number; new_7d: number }
  activity: { favorites: number; saved_words: number; comments: number; comments_7d: number; open_reports: number }
  catalog: { schools: number; majors: number; scholarships: number; upcoming_events: number }
  /** published records not checked for 90+ days (oldest first) */
  stale: {
    total: number
    by_kind: Record<StaleKind, number>
    items: { kind: StaleKind; id: number; name: string; last_verified_at: string | null; edit_path: string }[]
  }
  jobs: { job: JobName; last_run_at: string | null; last_ok: boolean | null; last_message: string | null; failures_7d: number }[]
  recent_failures: { job: JobName; message: string; ran_at: string }[]
}

export function useAdminStats() {
  return useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: ({ signal }) => api.get<AdminStats>('/admin/stats', signal),
  })
}
