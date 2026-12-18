import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from 'i18next'
import { describe, expect, it } from 'vitest'

import { makeUser, signedInAs } from '@/test/mockApi'
import { renderApp } from '@/test/render'

const user = userEvent.setup()

const loginOk = (u = makeUser()) => ({
  'POST /auth/login': [200, { access_token: 'access-1', user: u }] as [number, unknown],
})

async function fillSignIn(email: string, password: string) {
  await user.type(screen.getByLabelText('Email'), email)
  await user.type(screen.getByLabelText('Password'), password)
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
}

describe('staying signed in', () => {
  it('restores the session when the site opens', async () => {
    await renderApp('/', { api: signedInAs(makeUser()) })

    expect(await screen.findByRole('button', { name: /My page/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Sign in' })).not.toBeInTheDocument()
  })

  it('uses the language saved in the account', async () => {
    await renderApp('/schools', { api: signedInAs(makeUser({ preferred_lang: 'ja' })) })

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('学校をさがす')
  })
})

describe('sign in', () => {
  it('checks the fields before sending anything', async () => {
    const { api } = await renderApp('/signin')

    await user.click(await screen.findByRole('button', { name: 'Sign in' }))

    expect(screen.getByText('Please enter a valid email address.')).toBeInTheDocument()
    expect(screen.getByText('Please fill this in.')).toBeInTheDocument()
    expect(api.calls('POST /auth/login')).toHaveLength(0)
  })

  it('signs in and goes back to the page from ?next=', async () => {
    const { api, router } = await renderApp('/signin?next=%2Fschools', { api: loginOk() })

    await fillSignIn('  demo.student@example.com ', 'nxtstep-demo')

    await waitFor(() => expect(router.state.location.pathname).toBe('/schools'))
    expect(api.calls('POST /auth/login')[0].body).toEqual({
      email: 'demo.student@example.com',
      password: 'nxtstep-demo',
    })
    expect(await screen.findByRole('button', { name: /My page/ })).toBeInTheDocument()
  })

  it('accepts an email typed with the Japanese keyboard (full-width letters)', async () => {
    const { api } = await renderApp('/signin', { api: loginOk() })

    await fillSignIn('ｄｅｍｏ．ｓｔｕｄｅｎｔ＠ｅｘａｍｐｌｅ．ｃｏｍ', 'nxtstep-demo')

    await waitFor(() => expect(api.calls('POST /auth/login')).toHaveLength(1))
    expect(api.calls('POST /auth/login')[0].body).toMatchObject({ email: 'demo.student@example.com' })
  })

  it('never redirects to another website', async () => {
    const { router } = await renderApp('/signin?next=https%3A%2F%2Fevil.example', { api: loginOk() })

    await fillSignIn('demo.student@example.com', 'nxtstep-demo')

    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  })

  it('shows a clear message for a wrong password', async () => {
    await renderApp('/signin', {
      api: {
        'POST /auth/login': [
          401,
          { error: { code: 'invalid_credentials', message: 'Email or password is wrong.' } },
        ],
      },
    })

    await fillSignIn('demo.student@example.com', 'wrong-pass')

    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is wrong.')
  })

  it('shows the rate-limit message in Japanese too', async () => {
    await i18n.changeLanguage('ja')
    await renderApp('/signin', {
      api: {
        'POST /auth/login': [429, { error: { code: 'rate_limited', message: 'Too many' } }],
      },
    })

    await user.type(screen.getByLabelText('メールアドレス'), 'a@example.com')
    await user.type(screen.getByLabelText('パスワード'), 'whatever1')
    await user.click(screen.getByRole('button', { name: 'ログイン' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('試行回数が多すぎます')
  })
})

describe('sign up', () => {
  it('checks password length and the privacy checkbox', async () => {
    const { api } = await renderApp('/signup')

    await user.type(screen.getByLabelText('Display name'), 'Hset')
    await user.type(screen.getByLabelText('Email'), 'new@example.com')
    await user.type(screen.getByLabelText('Password'), 'short')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument()
    expect(screen.getByText('Please agree to the privacy policy.')).toBeInTheDocument()
    expect(api.calls('POST /auth/register')).toHaveLength(0)
  })

  it('creates the account in the chosen language and signs in', async () => {
    const created = makeUser({ email: 'new@example.com', preferred_lang: 'ja', email_verified: false })
    const { api, router } = await renderApp('/signup', {
      api: { 'POST /auth/register': [201, { access_token: 'access-1', user: created }] },
    })

    await user.type(screen.getByLabelText('Display name'), ' Hset ')
    await user.type(screen.getByLabelText('Email'), 'new@example.com')
    await user.type(screen.getByLabelText('Password'), 'secret-pass-1')
    await user.click(screen.getByRole('radio', { name: '日本語' }))
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(api.calls('POST /auth/register')[0].body).toEqual({
      display_name: 'Hset',
      email: 'new@example.com',
      password: 'secret-pass-1',
      preferred_lang: 'ja',
      agree_privacy: true,
    })
    // The site switches to Japanese, and asks to confirm the email.
    expect(await screen.findByText(/メールアドレスを確認してください/)).toBeInTheDocument()
  })

  it('says when the email is already registered', async () => {
    await renderApp('/signup', {
      api: { 'POST /auth/register': [409, { error: { code: 'email_taken', message: 'x' } }] },
    })

    await user.type(screen.getByLabelText('Display name'), 'Hset')
    await user.type(screen.getByLabelText('Email'), 'taken@example.com')
    await user.type(screen.getByLabelText('Password'), 'secret-pass-1')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('already exists')
  })
})

describe('signed in', () => {
  it('signs out from the user menu (with the CSRF header)', async () => {
    document.cookie = 'csrf_refresh_token=csrf-123; path=/'
    const { api } = await renderApp('/', { api: signedInAs(makeUser()) })

    await user.click(await screen.findByRole('button', { name: /My page/ }))
    await user.click(screen.getByRole('menuitem', { name: 'Sign out' }))

    expect(await screen.findAllByRole('link', { name: 'Sign in' })).not.toHaveLength(0)
    expect(api.calls('POST /auth/logout')[0].headers['X-CSRF-TOKEN']).toBe('csrf-123')
  })

  it('shows the admin link only to admins', async () => {
    await renderApp('/', { api: signedInAs(makeUser({ role: 'admin' })) })

    await user.click(await screen.findByRole('button', { name: /My page/ }))

    expect(screen.getByRole('menuitem', { name: 'Admin dashboard' })).toHaveAttribute('href', '/admin')
  })

  it('asks unverified users to confirm their email, and can resend', async () => {
    const { api } = await renderApp('/', {
      api: {
        ...signedInAs(makeUser({ email_verified: false })),
        'POST /auth/resend-verification': [202, { message: 'sent' }],
      },
    })

    await user.click(await screen.findByRole('button', { name: 'Send again' }))

    expect(await screen.findByText('Sent! Check your inbox.')).toBeInTheDocument()
    expect(api.calls('POST /auth/resend-verification')[0].headers.Authorization).toBe(
      'Bearer access-1',
    )
  })

  it('gets a new access token when it expires, then retries', async () => {
    let meCalls = 0
    const { api } = await renderApp('/', {
      api: {
        ...signedInAs(makeUser({ preferred_lang: 'en' })),
        'PATCH /me': () => {
          meCalls += 1
          return meCalls === 1
            ? [401, { error: { code: 'token_expired', message: 'expired' } }]
            : [200, makeUser({ preferred_lang: 'ja' })]
        },
      },
    })
    await screen.findByRole('button', { name: /My page/ })

    // Switching language saves it to the account (PATCH /me).
    await user.click(screen.getByRole('button', { name: '日本語' }))

    await waitFor(() => expect(meCalls).toBe(2))
    expect(api.calls('POST /auth/refresh')).toHaveLength(2) // on start + after expiry
  })
})

describe('email links', () => {
  it('confirms the email from the link', async () => {
    const { api } = await renderApp('/verify-email?token=abc', {
      api: { 'POST /auth/verify-email': [200, { message: 'ok' }] },
    })

    expect(await screen.findByRole('status')).toHaveTextContent('Your email address is confirmed')
    expect(api.calls('POST /auth/verify-email')[0].body).toEqual({ token: 'abc' })
  })

  it('explains an expired confirmation link', async () => {
    await renderApp('/verify-email?token=old', {
      api: { 'POST /auth/verify-email': [400, { error: { code: 'link_expired', message: 'x' } }] },
    })

    expect(await screen.findByRole('alert')).toHaveTextContent('This link has expired')
  })

  it('forgot password: same message for every email', async () => {
    await renderApp('/forgot-password', {
      api: { 'POST /auth/password-reset': [202, { message: 'ok' }] },
    })

    await user.type(screen.getByLabelText('Email'), 'someone@example.com')
    await user.click(screen.getByRole('button', { name: 'Send reset link' }))

    expect(await screen.findByRole('status')).toHaveTextContent('If an account exists')
  })

  it('reset password: both passwords must match', async () => {
    const { api } = await renderApp('/reset-password?token=abc')

    await user.type(screen.getByLabelText('New password'), 'brand-new-pass')
    await user.type(screen.getByLabelText('New password again'), 'brand-new-pazz')
    await user.click(screen.getByRole('button', { name: 'Set new password' }))

    expect(screen.getByText('The two passwords are different.')).toBeInTheDocument()
    expect(api.calls('POST /auth/password-reset/confirm')).toHaveLength(0)
  })

  it('reset password: success, then sign in', async () => {
    const { api } = await renderApp('/reset-password?token=abc', {
      api: { 'POST /auth/password-reset/confirm': [200, { message: 'ok' }] },
    })

    await user.type(screen.getByLabelText('New password'), 'brand-new-pass')
    await user.type(screen.getByLabelText('New password again'), 'brand-new-pass')
    await user.click(screen.getByRole('button', { name: 'Set new password' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Your password has been changed')
    expect(screen.queryByLabelText('New password')).not.toBeInTheDocument() // form is gone
    expect(api.calls('POST /auth/password-reset/confirm')[0].body).toEqual({
      token: 'abc',
      password: 'brand-new-pass',
    })
  })

  it('reset password: a used link offers a new one', async () => {
    await renderApp('/reset-password?token=used', {
      api: {
        'POST /auth/password-reset/confirm': [400, { error: { code: 'link_used', message: 'x' } }],
      },
    })

    await user.type(screen.getByLabelText('New password'), 'brand-new-pass')
    await user.type(screen.getByLabelText('New password again'), 'brand-new-pass')
    await user.click(screen.getByRole('button', { name: 'Set new password' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('already used')
    expect(screen.getByRole('link', { name: 'Get a new link' })).toHaveAttribute(
      'href',
      '/forgot-password',
    )
  })
})
