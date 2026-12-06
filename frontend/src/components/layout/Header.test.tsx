import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { renderApp } from '@/test/render'

describe('Header', () => {
  it('shows the main menu and sign-in links', async () => {
    await renderApp('/')
    const nav = screen.getAllByRole('navigation', { name: 'Main menu' })[0]

    for (const label of ['Schools', 'Scholarships', 'Open campus', 'Japanese']) {
      expect(within(nav).getByRole('link', { name: label })).toBeInTheDocument()
    }
    expect((await screen.findAllByRole('link', { name: 'Sign in' }))[0]).toHaveAttribute(
      'href',
      '/signin',
    )
    expect(screen.getAllByRole('link', { name: 'Sign up free' })[0]).toHaveAttribute(
      'href',
      '/signup',
    )
  })

  it('marks the current page in the menu', async () => {
    await renderApp('/schools')
    const nav = screen.getAllByRole('navigation', { name: 'Main menu' })[0]

    expect(within(nav).getByRole('link', { name: 'Schools' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('switches the whole page to Japanese and remembers it', async () => {
    const user = userEvent.setup()
    await renderApp('/schools')

    await user.click(screen.getByRole('button', { name: '日本語' }))

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('学校をさがす')
    expect((await screen.findAllByRole('link', { name: 'ログイン' }))[0]).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('ja')
    expect(localStorage.getItem('nxtstep.lang')).toBe('ja')
    // (On /schools the "Japanese" field chip is also called 日本語, so look inside the switch.)
    const languageSwitch = screen.getByRole('group', { name: '言語' })
    expect(within(languageSwitch).getByRole('button', { name: '日本語' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('opens and closes the phone menu', async () => {
    const user = userEvent.setup()
    await renderApp('/')

    const button = screen.getByRole('button', { name: 'Open menu' })
    expect(button).toHaveAttribute('aria-expanded', 'false')

    await user.click(button)
    expect(screen.getByRole('button', { name: 'Close menu' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    expect(document.getElementById('mobile-menu')).toBeInTheDocument()

    await user.click(within(document.getElementById('mobile-menu')!).getByRole('link', { name: 'Japanese' }))
    // The Japanese page loads its code first, then the menu closes.
    await waitFor(() => expect(document.getElementById('mobile-menu')).not.toBeInTheDocument())
  })
})
