import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { renderApp } from '@/test/render'

describe('pages', () => {
  it.each([
    ['/schools', 'Find your school'],
    ['/scholarships', 'Find money for your studies.'],
    ['/open-campus', 'Open campus calendar'],
    ['/japanese', 'Study Japanese, a little every day.'],
    ['/compare', 'Compare'],
    ['/me', 'My page'],
  ])('%s shows its title', (path, title) => {
    renderApp(path)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(title)
  })

  it('shows 404 for an unknown address', () => {
    renderApp('/does-not-exist')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Page not found')
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/')
  })

  it('sign-up page has no site header, like the design', () => {
    renderApp('/signup')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Create your free account')
    expect(screen.queryByRole('navigation', { name: 'Main menu' })).not.toBeInTheDocument()
  })

  it('admin area uses its own layout', () => {
    renderApp('/admin')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Admin dashboard')
    expect(screen.getByText('Only admins can see this area.')).toBeInTheDocument()
  })
})
