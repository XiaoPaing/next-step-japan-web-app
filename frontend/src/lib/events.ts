/** Open campus calendar data (HLD M5, flow F4; design p.11). */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useAuth } from '@/auth/useAuth'
import type { Language } from '@/i18n'

import { API_BASE, api } from './api'
import type { Campus, OpenCampusEvent, SchoolCard } from './catalog'

type SchoolLink = Pick<SchoolCard, 'id' | 'slug' | 'type' | 'name_ja' | 'name_en' | 'prefecture'> & {
  website: string | null
}

export interface CalendarEvent extends OpenCampusEvent {
  school: SchoolLink
  campus: Campus | null
}

export interface CalendarDeadline {
  /** The admission route id */
  id: number
  date: string
  name_ja: string | null
  name_en: string | null
  major: { id: number; name_ja: string; name_en: string | null }
  school: SchoolLink
  source_url: string | null
}

export interface CalendarData {
  events: CalendarEvent[]
  deadlines: CalendarDeadline[]
}

/** Events and deadlines from `from` to `to` ("2026-12-01"), optionally only my favorites. */
export function useCalendar(from: string, to: string, mine: boolean) {
  const { status } = useAuth()
  return useQuery({
    queryKey: ['calendar', from, to, mine],
    queryFn: ({ signal }) =>
      api.get<CalendarData>(`/events?from=${from}&to=${to}${mine ? '&mine=true' : ''}`, signal),
    enabled: !mine || status === 'signedIn',
    placeholderData: keepPreviousData,
  })
}

/** Download links for one item (.ics works with Apple Calendar and Outlook). */
export const eventIcsUrl = (id: number, lang: Language) => `${API_BASE}/events/${id}.ics?lang=${lang}`
export const deadlineIcsUrl = (id: number, lang: Language) => `${API_BASE}/deadlines/${id}.ics?lang=${lang}`

/** The address calendar apps subscribe to. The token is secret: anyone with it sees the feed. */
export function feedUrl(token: string): string {
  const base = API_BASE.startsWith('http') ? API_BASE : `${window.location.origin}${API_BASE}`
  return `${base}/calendar/${token}.ics`
}

export function useFeedToken() {
  const { status } = useAuth()
  return useQuery({
    queryKey: ['calendar', 'feed'],
    queryFn: ({ signal }) => api.get<{ token: string }>('/me/calendar-feed', signal),
    enabled: status === 'signedIn',
    staleTime: Infinity,
  })
}

export function useResetFeed() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => api.post<{ token: string }>('/me/calendar-feed'),
    onSuccess: (data) => queryClient.setQueryData(['calendar', 'feed'], data),
  })
}
