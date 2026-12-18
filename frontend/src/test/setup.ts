/** Runs before every test file. */
import '@testing-library/jest-dom/vitest'
import '@/i18n'

import { cleanup } from '@testing-library/react'
import i18n from 'i18next'
import { afterEach, beforeEach, vi } from 'vitest'

import { setAccessToken, setTokenRenewer } from '@/lib/api'

// The test browser (jsdom) has no scrolling; React Router's scroll restoration calls it.
window.scrollTo = vi.fn() as unknown as typeof window.scrollTo

beforeEach(async () => {
  localStorage.clear()
  document.cookie = 'csrf_refresh_token=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  setAccessToken(null)
  setTokenRenewer(null)
  await i18n.changeLanguage('en')
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

// Check that no test depends on today's date: run them "on another day" with
//   VITE_FAKE_NOW=2027-06-01 pnpm test
// Only the clock (Date) is faked; timers still run normally.
// Started here, before the test files load, so their own "today" uses the fake date too.
const fakeNow = import.meta.env.VITE_FAKE_NOW as string | undefined
if (fakeNow) {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(fakeNow), shouldAdvanceTime: true })
}
