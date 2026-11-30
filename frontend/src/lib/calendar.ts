/**
 * "Add to Google Calendar" link (HLD F4). It opens Google Calendar with the event
 * filled in, so no Google sign-in or API key is needed on our side.
 * (The .ics download for Apple / Outlook comes from the API in step 2.3.)
 */

interface CalendarEvent {
  title: string
  start: string // ISO date-time
  end?: string | null
  details?: string
  location?: string
}

/** 2026-12-12T01:00:00Z -> "20261212T010000Z" (the format Google wants) */
function googleTime(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

const TWO_HOURS = 2 * 60 * 60 * 1000

export function googleCalendarUrl(event: CalendarEvent): string {
  const end = event.end ?? new Date(new Date(event.start).getTime() + TWO_HOURS).toISOString()
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${googleTime(event.start)}/${googleTime(end)}`,
  })
  if (event.details) params.set('details', event.details)
  if (event.location) params.set('location', event.location)
  return `https://calendar.google.com/calendar/render?${params.toString()}`
}
