/**
 * Admin data: talks to /api/v1/admin (admins only).
 *
 * Saving (HLD flow F7): a draft is saved directly; a published record is NOT
 * changed, the API creates change proposals for review instead (step 1.9).
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { api } from './api'
import type { Page } from './types'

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
  source: string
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
