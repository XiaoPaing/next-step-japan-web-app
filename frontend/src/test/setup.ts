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
