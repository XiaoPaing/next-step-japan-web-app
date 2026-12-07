import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import type { AdminHotTopic, HotTopicDay } from '@/lib/admin'
import { type Call, makeUser, signedInAs } from '@/test/mockApi'
import { renderApp } from '@/test/render'

const TODAY = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)

const TOPIC: AdminHotTopic = {
  id: 1, topic_date: TODAY, position: 1, title_ja: '大学の入試が変わります', summary_ja: '入試の方法が変わります。',
  source_url: 'https://www.mext.go.jp/1.html', status: 'draft', published_at: null,
  vocab: [{ id: 10, word: '入試', reading: 'にゅうし', meaning_en: 'entrance exam', jlpt_level: 'N2' }],
}  // prettier-ignore

type Routes = Record<string, [number, unknown] | ((c: Call) => [number, unknown])>
function renderPage(day: Partial<HotTopicDay>, api: Routes = {}) {
  return renderApp('/admin/hot-topics', {
    api: {
      ...signedInAs(makeUser({ role: 'admin' })),
      'GET /admin/summary': [200, { pending_proposals: 0, draft_schools: 0, draft_scholarships: 0, draft_hot_topics: 1 }],
      'GET /admin/hot-topics': [200, { date: TODAY, ai_enabled: false, ai_provider: 'none', workflow_url: null, topics: [], ...day }],
      ...api,
    },
  })
}

describe('Admin → Hot topics', () => {
  it('shows the day’s topics to check, with the sidebar badge', async () => {
    await renderPage({ topics: [TOPIC] })

    expect(await screen.findByDisplayValue('大学の入試が変わります')).toBeInTheDocument()
    expect(screen.getByDisplayValue('にゅうし')).toBeInTheDocument()
    expect(screen.getByText('Draft')).toBeInTheDocument()
    const menu = screen.getByRole('navigation', { name: 'Admin menu' })
    expect(within(menu).getByRole('link', { name: /Hot topics\s*1/ })).toHaveAttribute('href', '/admin/hot-topics')
  })

  it('edits a topic: the words are sent too', async () => {
    const user = userEvent.setup()
    const { api } = await renderPage({ topics: [TOPIC] }, { 'PATCH /admin/hot-topics/1': [200, TOPIC] })
    const title = await screen.findByLabelText('Title (Japanese)')

    await user.clear(title)
    await user.type(title, '入試のニュース')
    await user.click(screen.getByRole('button', { name: '+ Add a word' }))
    await user.type(screen.getByLabelText('Word 2'), '変更')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(api.calls('PATCH /admin/hot-topics/1')).toHaveLength(1))
    expect(api.calls('PATCH /admin/hot-topics/1')[0].body).toEqual({
      title_ja: '入試のニュース',
      summary_ja: '入試の方法が変わります。',
      source_url: 'https://www.mext.go.jp/1.html',
      vocab: [
        { word: '入試', reading: 'にゅうし', meaning_en: 'entrance exam', jlpt_level: 'N2' },
        { word: '変更', reading: null, meaning_en: null, jlpt_level: null },
      ],
    })
    expect(await screen.findByText('Saved.')).toBeInTheDocument()
  })

  it('publishes, and deletes only after a second click', async () => {
    const user = userEvent.setup()
    const { api } = await renderPage(
      { topics: [TOPIC] },
      { 'POST /admin/hot-topics/1/publish': [200, { ...TOPIC, status: 'published' }], 'DELETE /admin/hot-topics/1': [204, null] },
    )
    await screen.findByDisplayValue('大学の入試が変わります')

    await user.click(screen.getByRole('button', { name: 'Publish' }))
    await waitFor(() => expect(api.calls('POST /admin/hot-topics/1/publish')).toHaveLength(1))

    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(api.calls('DELETE /admin/hot-topics/1')).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: 'Really delete this topic?' }))
    await waitFor(() => expect(api.calls('DELETE /admin/hot-topics/1')).toHaveLength(1))
  })

  it('writes a topic by hand when AI is off', async () => {
    const user = userEvent.setup()
    const { api } = await renderPage({}, { 'POST /admin/hot-topics': [201, TOPIC] })
    expect(await screen.findByText(/AI is switched off/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Draft with AI' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Write a topic/ }))
    await user.type(screen.getByLabelText('Title (Japanese)'), '奨学金の募集')
    await user.type(screen.getByLabelText('Summary (easy Japanese, 2–3 sentences)'), '新しい奨学金があります。')
    await user.type(screen.getByLabelText('Link to the news'), 'https://www.mext.go.jp/2.html')
    await user.type(screen.getByLabelText('Word 1'), '募集')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(api.calls('POST /admin/hot-topics')).toHaveLength(1))
    expect(api.calls('POST /admin/hot-topics')[0].body).toMatchObject({ topic_date: TODAY, title_ja: '奨学金の募集' })
  })

  it('lets the AI draft an empty day, and shows its message', async () => {
    const user = userEvent.setup()
    const { api } = await renderPage(
      { ai_enabled: true, ai_provider: 'gemini' },
      { 'POST /admin/hot-topics/generate': [200, { ok: false, created: 0, message: 'The free AI limit is used up for now. Try again later.' }] },
    )

    await user.click(await screen.findByRole('button', { name: 'Draft with AI' }))

    expect(await screen.findByText('The free AI limit is used up for now. Try again later.')).toBeInTheDocument()
    expect(api.calls('POST /admin/hot-topics/generate')[0].body).toEqual({ date: TODAY })
  })

  it('on Render (github mode) the AI is started on GitHub, then Refresh', async () => {
    const user = userEvent.setup()
    const url = 'https://github.com/team/repo/actions/workflows/hot-topics.yml'
    let topics: AdminHotTopic[] = []
    const { api } = await renderPage({}, {
      'GET /admin/hot-topics': () => [200, { date: TODAY, ai_enabled: false, ai_provider: 'github', workflow_url: url, topics }],
    })

    const link = await screen.findByRole('link', { name: /Draft with AI on GitHub/ })
    expect(link).toHaveAttribute('href', url)
    expect(screen.getByText(/click “Run workflow”/)).toBeInTheDocument()
    expect(screen.queryByText(/AI is switched off/)).not.toBeInTheDocument()

    topics = [TOPIC]  // GitHub saved the drafts
    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(await screen.findByDisplayValue('大学の入試が変わります')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Draft with AI on GitHub/ })).not.toBeInTheDocument()
    expect(api.calls('GET /admin/hot-topics').length).toBeGreaterThan(1)
  })
})
