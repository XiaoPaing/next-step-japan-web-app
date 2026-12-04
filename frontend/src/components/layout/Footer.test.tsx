import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { renderApp } from '@/test/render'

describe('Footer feedback link (step 2.6)', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('is hidden when no feedback form is set', async () => {
    vi.stubEnv('VITE_FEEDBACK_URL', '')
    await renderApp('/')
    const footer = screen.getByRole('navigation', { name: 'Footer' })

    expect(within(footer).queryByRole('link', { name: 'Send feedback' })).toBeNull()
  })

  it('opens the feedback form in a new tab', async () => {
    vi.stubEnv('VITE_FEEDBACK_URL', 'https://forms.gle/example')
    await renderApp('/')
    const footer = screen.getByRole('navigation', { name: 'Footer' })
    const link = within(footer).getByRole('link', { name: 'Send feedback' })

    expect(link).toHaveAttribute('href', 'https://forms.gle/example')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noreferrer')
  })
})
