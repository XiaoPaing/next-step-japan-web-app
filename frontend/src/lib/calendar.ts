/**
 * "Add to Google Calendar" link (HLD F4). It opens Google Calendar with the event
 * filled in, so no Google sign-in or API key is needed on our side.
 * (The .ics download for Apple / Outlook comes from the API: lib/events.ts.)
 */

interface CalendarEvent {
  title: string
  /** ISO date-time, or "2027-01-09" with allDay */
  start: string
  allDay?: boolean
  end?: string | null
  details?: string
  location?: string
}

/** 2026-12-12T01:00:00Z -> "20261212T010000Z" (the format Google wants) */
function googleTime(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

const TWO_HOURS = 2 * 60 * 60 * 1000

/** "2027-01-09" -> "20270109/20270110" (an all-day event; the end day is not included) */
function googleDays(day: string): string {
  const next = new Date(`${day}T00:00:00Z`)
  next.setUTCDate(next.getUTCDate() + 1)
  return `${day.replace(/-/g, '')}/${next.toISOString().slice(0, 10).replace(/-/g, '')}`
}

export function googleCalendarUrl(event: CalendarEvent): string {
  const end = event.end ?? new Date(new Date(event.start).getTime() + TWO_HOURS).toISOString()
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: event.allDay ? googleDays(event.start) : `${googleTime(event.start)}/${googleTime(end)}`,
  })
  if (event.details) params.set('details', event.details)
  if (event.location) params.set('location', event.location)
  return `https://calendar.google.com/calendar/render?${params.toString()}`
}
