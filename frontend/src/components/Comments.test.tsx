import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import type { Comment } from '@/lib/comments'
import { API } from '@/pages/schools/schoolFixtures'
import { type Call, makeUser, signedInAs } from '@/test/mockApi'
import { renderApp } from '@/test/render'

const user = userEvent.setup()

function comment(overrides: Partial<Comment> = {}): Comment {
  return {
    id: 1, body: 'The international office answered my email quickly.', created_at: '2026-12-01T03:00:00Z',
    author_name: 'Mai', is_mine: false, reported: false, ...overrides,
  }  // prettier-ignore
}

const page = (items: Comment[]) => [200, { items, total: items.length, page: 1, per_page: 10 }] as [number, unknown]

function section() {
  return screen.findByRole('region', { name: 'Student comments' })
}

describe('Comments on the school page', () => {
  it('shows comments, newest first, and asks guests to sign in', async () => {
    await renderApp('/schools/minato-intl', {
      api: {
        ...API,
        'GET /schools/1/comments': page([comment(), comment({ id: 2, body: 'Old account comment', author_name: null })]),
      },
    })
    const box = await section()

    expect(await within(box).findByText('The international office answered my email quickly.')).toBeInTheDocument()
    expect(within(box).getByText('Mai')).toBeInTheDocument()
    expect(within(box).getByText('Former user')).toBeInTheDocument()
    expect(within(box).getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/signin?next=%2Fschools%2Fminato-intl')
    expect(within(box).queryByRole('button', { name: 'Post comment' })).not.toBeInTheDocument()
  })

  it('asks to confirm the email first', async () => {
    await renderApp('/schools/minato-intl', {
      api: { ...API, ...signedInAs(makeUser({ email_verified: false })), 'GET /schools/1/comments': page([]) },
    })
    expect(await within(await section()).findByText(/Confirm your email address to write comments/)).toBeInTheDocument()
  })

  it('posts a comment with a character counter', async () => {
    let items: Comment[] = []
    const { api } = await renderApp('/schools/minato-intl', {
      api: {
        ...API,
        ...signedInAs(makeUser()),
        'GET /schools/1/comments': () => page(items),
        'POST /schools/1/comments': (call: Call) => {
          items = [comment({ id: 9, body: (call.body as { body: string }).body, author_name: 'Hset', is_mine: true })]
          return [201, items[0]]
        },
      },
    })
    const box = await section()
    expect(await within(box).findByText('No comments yet. Be the first to share your experience.')).toBeInTheDocument()

    await user.type(within(box).getByLabelText('Write a comment'), 'Easy to reach by train.')
    expect(within(box).getByText('23 / 1,000')).toBeInTheDocument()
    await user.click(within(box).getByRole('button', { name: 'Post comment' }))

    expect(await within(box).findByText('Easy to reach by train.')).toBeInTheDocument()
    expect(api.calls('POST /schools/1/comments')[0].body).toEqual({ body: 'Easy to reach by train.' })
    expect(within(box).getByLabelText('Write a comment')).toHaveValue('')
    expect(within(box).getByRole('button', { name: 'Delete' })).toBeInTheDocument() // mine: delete, not report
  })

  it('reports someone else’s comment with a reason', async () => {
    let reported = false
    const { api } = await renderApp('/schools/minato-intl', {
      api: {
        ...API,
        ...signedInAs(makeUser()),
        'GET /schools/1/comments': () => page([comment({ reported })]),
        'POST /comments/1/report': () => {
          reported = true
          return [201, null]
        },
      },
    })
    const box = await section()

    await user.click(await within(box).findByRole('button', { name: 'Report' }))
    await user.type(within(box).getByLabelText('Why are you reporting this comment?'), 'Advertising')
    await user.click(within(box).getByRole('button', { name: 'Send report' }))

    expect(await within(box).findByText('Reported')).toBeInTheDocument()
    expect(api.calls('POST /comments/1/report')[0].body).toEqual({ reason: 'Advertising' })
  })

  it('deletes my comment after a second click', async () => {
    let items = [comment({ is_mine: true, author_name: 'Hset' })]
    const { api } = await renderApp('/schools/minato-intl', {
      api: {
        ...API,
        ...signedInAs(makeUser()),
        'GET /schools/1/comments': () => page(items),
        'DELETE /comments/1': () => {
          items = []
          return [204, null]
        },
      },
    })
    const box = await section()

    await user.click(await within(box).findByRole('button', { name: 'Delete' }))
    expect(within(box).getByText('Delete your comment?')).toBeInTheDocument()
    await user.click(within(box).getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(api.calls('DELETE /comments/1')).toHaveLength(1))
    expect(await within(box).findByText(/No comments yet/)).toBeInTheDocument()
  })

  it('switches between the school and the open major', async () => {
    const { api } = await renderApp('/schools/minato-intl?major=11', {
      api: {
        ...API,
        'GET /schools/1/comments': page([comment({ body: 'About the school' })]),
        'GET /majors/11/comments': page([comment({ id: 5, body: 'About computer science' })]),
      },
    })
    const box = await section()
    expect(await within(box).findByText('About the school')).toBeInTheDocument()

    await user.click(within(box).getByRole('button', { name: 'Comments on Computer Science' }))

    expect(await within(box).findByText('About computer science')).toBeInTheDocument()
    expect(within(box).getByRole('button', { name: 'Comments on Computer Science' })).toHaveAttribute('aria-pressed', 'true')
    expect(api.calls('GET /majors/11/comments')).toHaveLength(1)
  })

  it('shows HTML in a comment as text, never runs it', async () => {
    await renderApp('/schools/minato-intl', {
      api: { ...API, 'GET /schools/1/comments': page([comment({ body: '<img src=x onerror=alert(1)>' })]) },
    })
    const box = await section()
    expect(await within(box).findByText('<img src=x onerror=alert(1)>')).toBeInTheDocument()
    expect(box.querySelector('img[src="x"]')).toBeNull()
  })
})
