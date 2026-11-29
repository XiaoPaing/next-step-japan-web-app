/** Runs before every test file. */
import '@testing-library/jest-dom/vitest'
import '@/i18n'

import { cleanup } from '@testing-library/react'
import i18n from 'i18next'
import { afterEach, beforeEach, vi } from 'vitest'

// The test browser (jsdom) has no scrolling; React Router's scroll restoration calls it.
window.scrollTo = vi.fn() as unknown as typeof window.scrollTo

beforeEach(async () => {
  localStorage.clear()
  await i18n.changeLanguage('en')
})

afterEach(() => cleanup())
