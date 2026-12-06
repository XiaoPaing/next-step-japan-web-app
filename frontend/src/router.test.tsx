import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { makeUser, signedInAs } from '@/test/mockApi'
import { renderApp } from '@/test/render'

describe('pages', () => {
  it.each([
    ['/schools', 'Find your school'],
    ['/scholarships', 'Find money for your studies.'],
    ['/open-campus', 'Open campus calendar'],
    ['/japanese', 'Study for JLPT N2, a little every day.'],
  ])('%s shows its title', async (path, title) => {
    await renderApp(path)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(title)
  })

  it('shows 404 for an unknown address', async () => {
    await renderApp('/does-not-exist')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Page not found')
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/')
  })

  it('sign-up page has no site header, like the design', async () => {
    await renderApp('/signup')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Create your free account')
    expect(screen.queryByRole('navigation', { name: 'Main menu' })).not.toBeInTheDocument()
  })
})

describe('protected pages', () => {
  it('My page sends guests to sign in, and back afterwards', async () => {
    const { router } = await renderApp('/me')

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/signin')
    expect(router.state.location.search).toBe('?next=%2Fme')
  })

  it('My page works when signed in', async () => {
    await renderApp('/me', { api: signedInAs(makeUser()) })

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('My page')
  })

  it('compare needs sign-in too, and comes back afterwards', async () => {
    const { router } = await renderApp('/compare?type=school')

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(router.state.location.search).toBe('?next=%2Fcompare%3Ftype%3Dschool')
  })

  it('admin area refuses students', async () => {
    await renderApp('/admin', { api: signedInAs(makeUser({ role: 'student' })) })

    expect(await screen.findByRole('heading', { name: 'Admins only' })).toBeInTheDocument()
    expect(screen.queryByText('Only admins can see this area.')).not.toBeInTheDocument()
  })

  it('admin area opens for admins, with its own layout', async () => {
    await renderApp('/admin', { api: signedInAs(makeUser({ role: 'admin' })) })

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Admin dashboard')
    expect(screen.getByText('Only admins can see this area.')).toBeInTheDocument()
  })
})
