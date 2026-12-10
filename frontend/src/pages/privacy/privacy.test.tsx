import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { renderApp } from '@/test/render'

afterEach(() => vi.unstubAllEnvs())

describe('Privacy policy', () => {
  it('is linked from the footer and has every section', async () => {
    await renderApp('/privacy')

    expect(await screen.findByRole('heading', { level: 1, name: 'Privacy policy' })).toBeInTheDocument()
    expect(screen.getByText(/Last updated: December 8, 2026/)).toBeInTheDocument()
    const contents = screen.getByRole('navigation', { name: 'Contents' })
    expect(within(contents).getAllByRole('link')).toHaveLength(9)
    expect(within(contents).getByRole('link', { name: 'Cookies and storage in your browser' })).toHaveAttribute('href', '#cookies')
    expect(screen.getByRole('contentinfo')).toContainElement(screen.getAllByRole('link', { name: 'Privacy policy' })[0])
  })

  it('names the outside services and what they receive', async () => {
    await renderApp('/privacy')
    const services = await screen.findByRole('region', { name: /Services that help us run the site/ })
    for (const name of ['Neon', 'Render', 'Vercel', 'Brevo', 'GitHub', 'Google Gemini']) {
      expect(within(services).getByRole('link', { name })).toHaveAttribute('target', '_blank')
    }
    expect(within(services).getByText(/only public news headlines and public web pages, never your personal data/)).toBeInTheDocument()
  })

  it('links to the account settings, and to the feedback form when it is set', async () => {
    vi.stubEnv('VITE_FEEDBACK_URL', 'https://forms.example.com/nxtstep')
    await renderApp('/privacy')
    const choices = await screen.findByRole('region', { name: /Your choices/ })
    expect(within(choices).getByRole('link', { name: 'My page → Account' })).toHaveAttribute('href', '/me/account')
    expect(screen.getByRole('link', { name: 'Open the feedback form' })).toHaveAttribute('href', 'https://forms.example.com/nxtstep')
  })
})
