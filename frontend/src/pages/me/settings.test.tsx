import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import type { NotificationSettings } from '@/lib/notifications'
import { makeUser, signedInAs } from '@/test/mockApi'
import { renderApp } from '@/test/render'

const user = userEvent.setup()

const DEFAULTS: NotificationSettings = {
  email_enabled: true,
  remind_open_campus_days: [7, 1],
  remind_deadline_days: [7, 1],
  notify_data_change: true,
}

/** A tiny settings server: PATCH changes what GET returns. */
function settingsServer(start = DEFAULTS) {
  let saved = { ...start }
  return {
    'GET /favorites': [200, []] as [number, unknown],
    'GET /me/notifications': () => [200, saved] as [number, unknown],
    'PATCH /me/notifications': (call: { body: unknown }) => {
      saved = { ...saved, ...(call.body as Partial<NotificationSettings>) }
      return [200, saved] as [number, unknown]
    },
  }
}

describe('My page → Reminders', () => {
  it('shows my settings and saves each change at once', async () => {
    const { api } = await renderApp('/me/reminders', {
      api: { ...signedInAs(makeUser({ email_verified: true })), ...settingsServer() },
    })
    expect(await screen.findByRole('switch', { name: 'Reminder emails' })).toBeChecked()
    const openCampus = screen.getByRole('group', { name: 'Open campus days' })
    expect(within(openCampus).getByRole('checkbox', { name: '7 days before' })).toBeChecked()
    expect(within(openCampus).getByRole('checkbox', { name: '1 day before' })).toBeChecked()
    expect(within(openCampus).getByRole('checkbox', { name: '3 days before' })).not.toBeChecked()

    await user.click(within(openCampus).getByRole('checkbox', { name: '3 days before' }))

    await waitFor(() => expect(api.calls('PATCH /me/notifications')).toHaveLength(1))
    expect(api.calls('PATCH /me/notifications')[0].body).toEqual({ remind_open_campus_days: [7, 3, 1] })
    expect(await screen.findByText('Saved.')).toBeInTheDocument()
  })

  it('turning emails off greys out the details', async () => {
    const { api } = await renderApp('/me/reminders', {
      api: { ...signedInAs(makeUser({ email_verified: true })), ...settingsServer() },
    })
    await user.click(await screen.findByRole('switch', { name: 'Reminder emails' }))

    const openCampus = screen.getByRole('group', { name: 'Open campus days' })
    await waitFor(() => expect(within(openCampus).getByRole('checkbox', { name: '7 days before' })).toBeDisabled())
    expect(api.calls('PATCH /me/notifications')[0].body).toEqual({ email_enabled: false })
    expect(screen.getByRole('switch', { name: /When a favorite updates/ })).toBeDisabled()
  })

  it('goes back if saving fails', async () => {
    await renderApp('/me/reminders', {
      api: {
        ...signedInAs(makeUser({ email_verified: true })),
        ...settingsServer(),
        'PATCH /me/notifications': [500, { error: { code: 'server_error', message: 'x' } }],
      },
    })
    const toggle = await screen.findByRole('switch', { name: /When a favorite updates/ })
    await user.click(toggle)

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    await waitFor(() => expect(toggle).toBeChecked())
  })

  it('tells unconfirmed users to confirm their email first', async () => {
    await renderApp('/me/reminders', { api: { ...signedInAs(makeUser({ email_verified: false })), ...settingsServer() } })
    expect(await screen.findByText(/reminders are only sent to confirmed addresses/)).toBeInTheDocument()
  })

  it('the sidebar links to each section', async () => {
    await renderApp('/me/reminders', { api: { ...signedInAs(makeUser()), ...settingsServer() } })
    const menu = await screen.findByRole('navigation', { name: 'My page' })
    expect(within(menu).getByRole('link', { name: /Reminders/ })).toHaveAttribute('aria-current', 'page')
    await user.click(within(menu).getByRole('link', { name: /Account/ }))
    expect(await screen.findByRole('heading', { name: 'Account', level: 2 })).toBeInTheDocument()
  })
})

describe('My page → Account', () => {
  it('saves the profile', async () => {
    const me = makeUser({ display_name: 'Hset' })
    const { api } = await renderApp('/me/account', {
      api: {
        ...signedInAs(me),
        'GET /favorites': [200, []],
        'PATCH /me': (call) => [200, { ...me, ...(call.body as object) }],
      },
    })
    const name = await screen.findByLabelText('Display name')
    await user.clear(name)
    await user.type(name, 'Hset Paing')
    await user.selectOptions(screen.getByLabelText('My JLPT level'), 'N2')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Saved.')).toBeInTheDocument()
    expect(api.calls('PATCH /me')[0].body).toEqual({ display_name: 'Hset Paing', preferred_lang: 'en', jlpt_level: 'N2' })
    expect(screen.getByText('Hset Paing', { selector: 'p' })).toBeInTheDocument() // sidebar updated
  })

  it('deleting needs the password, then signs out', async () => {
    const { api, router } = await renderApp('/me/account', {
      api: {
        ...signedInAs(makeUser()),
        'GET /favorites': [200, []],
        'DELETE /me': (call) =>
          (call.body as { password: string }).password === 'right-pass'
            ? [204, null]
            : [400, { error: { code: 'wrong_password', message: 'x' } }],
      },
    })
    await user.click(await screen.findByRole('button', { name: 'Delete my account…' }))
    const confirm = screen.getByRole('button', { name: 'Delete my account for good' })
    expect(confirm).toBeDisabled() // no password yet

    await user.type(screen.getByLabelText('Your password, to confirm'), 'wrong')
    await user.click(confirm)
    expect(await screen.findByText('The password is not correct.')).toBeInTheDocument()

    await user.clear(screen.getByLabelText('Your password, to confirm'))
    await user.type(screen.getByLabelText('Your password, to confirm'), 'right-pass')
    await user.click(confirm)

    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    await waitFor(() => expect(api.calls('POST /auth/logout')).toHaveLength(1))
    expect(await screen.findByRole('link', { name: 'Sign in' })).toBeInTheDocument()
  })
})

describe('Unsubscribe page', () => {
  it('stops emails only after the button is pressed', async () => {
    const { api } = await renderApp('/unsubscribe?token=abc.def', {
      api: { 'POST /notifications/unsubscribe': [200, { email_enabled: false }] },
    })
    await screen.findByRole('heading', { name: 'Stop NxtStep emails' })
    expect(api.calls('POST /notifications/unsubscribe')).toHaveLength(0) // opening the link does nothing

    await user.click(screen.getByRole('button', { name: 'Stop all emails' }))

    expect(await screen.findByText(/We won't send you reminder emails/)).toBeInTheDocument()
    expect(api.calls('POST /notifications/unsubscribe')[0].path).toBe('/notifications/unsubscribe?token=abc.def')
  })

  it('a bad link shows an error', async () => {
    await renderApp('/unsubscribe?token=bad', {
      api: { 'POST /notifications/unsubscribe': [400, { error: { code: 'link_invalid', message: 'x' } }] },
    })
    await user.click(await screen.findByRole('button', { name: 'Stop all emails' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})
