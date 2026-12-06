import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import type { HotTopic, JpItem, LevelSummary, SavedWord } from '@/lib/japanese'
import { type Call, makeUser, signedInAs } from '@/test/mockApi'
import { renderApp } from '@/test/render'

// ---------- Sample data ----------

const SUMMARY: LevelSummary[] = [
  { level: 'N3', counts: { vocab: 2140, kanji: 367, grammar: 16, reading: 2 } },
  { level: 'N2', counts: { vocab: 13, kanji: 367, grammar: 16, reading: 2 } },
  { level: 'N1', counts: { vocab: 2699, kanji: 1232, grammar: 15, reading: 2 } },
]

const vocab = (id: number, word: string, reading: string, meaning: string): JpItem => ({
  id, level: 'N2', category: 'vocab', title: word, source: 'tanos',
  content: { word, reading, meaning_en: meaning },
})  // prettier-ignore

const VOCAB = [
  vocab(1, '挑戦', 'ちょうせん', 'challenge'),
  vocab(2, '申請', 'しんせい', 'application (official)'),
  vocab(3, 'あいまい', 'あいまい', 'vague'),
]
const KANJI: JpItem = {
  id: 20, level: 'N2', category: 'kanji', title: '募', source: 'KANJIDIC',
  content: { kanji: '募', meanings: ['recruit', 'gather'], on: ['ぼ'], kun: ['つの(る)'], strokes: 12 },
}  // prettier-ignore
const GRAMMAR: JpItem = {
  id: 30, level: 'N2', category: 'grammar', title: '〜に応じて', source: 'team',
  content: { pattern: '〜に応じて', meaning_en: 'depending on', formation: 'N + に応じて',
             examples: [{ ja: '成績に応じて決まる。', en: 'It depends on grades.' }] },
}  // prettier-ignore
const READING: JpItem = {
  id: 40, level: 'N2', category: 'reading', title: '奨学金を申し込む前に', source: 'team',
  content: { title_en: 'Before applying', text_ja: '日本で学ぶ留学生にとって…', words: [],
             questions: [{ question_ja: '正しいものはどれか。', choices: ['返す', '返さない'], answer: 1 }] },
}  // prettier-ignore

const TOPICS: HotTopic[] = [
  {
    id: 1, topic_date: '2026-12-06', position: 1, title_ja: '大学の説明会', summary_ja: 'やさしい要約です。',
    source_url: 'https://example.com/news', source_name: '文部科学省 (MEXT)',
    vocab: [{ id: 100, word: '締め切り', reading: 'しめきり', meaning_en: 'deadline', jlpt_level: 'N2' }],
  },
]  // prettier-ignore

/** Answers GET /jp/items for the asked category (13 vocab items in N2 = 2 pages). */
function items(call: Call): [number, unknown] {
  const category = call.query.get('category')
  const page = Number(call.query.get('page'))
  const list = { vocab: page === 2 ? [vocab(13, '提出', 'ていしゅつ', 'submission')] : VOCAB, kanji: [KANJI], grammar: [GRAMMAR], reading: [READING] }[
    category as 'vocab'
  ]
  const total = category === 'vocab' ? 13 : 1
  return [200, { items: list, total, page, per_page: 12 }]
}

const API = {
  'GET /jp/summary': [200, SUMMARY] as [number, unknown],
  'GET /jp/items': items,
  'GET /jp/hot-topics': [200, TOPICS] as [number, unknown],
}

const saved = (overrides: Partial<SavedWord>): SavedWord => ({
  id: 1, word: '挑戦', reading: 'ちょうせん', meaning_en: 'challenge', jlpt_level: 'N2', source: 'study',
  from_topic_title: null, from_date: null, jp_item_id: 1, saved_at: '2026-12-06T00:00:00Z', ...overrides,
})  // prettier-ignore

// ---------- Tests ----------

describe('Japanese page (design p.12)', () => {
  it('guests can study: level, tabs with counts, word cards', async () => {
    const { api } = await renderApp('/japanese', { api: API })

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Study for JLPT N2')
    expect(await screen.findByText('挑戦')).toBeInTheDocument()
    expect(screen.getByText('ちょうせん')).toBeInTheDocument()
    expect(screen.getByText('application (official)')).toBeInTheDocument()
    expect(screen.getByText('Showing 1–12 of 13')).toBeInTheDocument()
    expect(screen.getAllByText('あいまい')).toHaveLength(1) // the reading isn't repeated for kana words
    expect(screen.getByRole('button', { name: /Vocab\s*13/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'N2' })).toHaveAttribute('aria-pressed', 'true')
    expect(api.calls('GET /jp/items')[0].query.get('level')).toBe('N2')
  })

  it('switching level and category asks for those items, and is kept in the address', async () => {
    const user = userEvent.setup()
    const { api, router } = await renderApp('/japanese', { api: API })
    await screen.findByText('挑戦')

    await user.click(screen.getByRole('button', { name: 'N1' }))
    await user.click(screen.getByRole('button', { name: /Kanji/ }))

    expect(await screen.findByText('recruit, gather')).toBeInTheDocument()
    expect(screen.getByText('つの(る)')).toBeInTheDocument()
    const last = api.calls('GET /jp/items').at(-1)!
    expect([last.query.get('level'), last.query.get('category')]).toEqual(['N1', 'kanji'])
    expect(router.state.location.search).toBe('?level=N1&category=kanji')
  })

  it('opens the level and tab from a link, and pages through the list', async () => {
    const user = userEvent.setup()
    const { router } = await renderApp('/japanese?level=N2&category=vocab', { api: API })
    await screen.findByText('挑戦')

    await user.click(screen.getByRole('button', { name: 'Page 2' }))

    expect(await screen.findByText('提出')).toBeInTheDocument()
    expect(router.state.location.search).toContain('page=2')
  })

  it('grammar and reading cards; reading has answers to reveal', async () => {
    const user = userEvent.setup()
    await renderApp('/japanese?category=grammar', { api: API })
    expect(await screen.findByText('〜に応じて')).toBeInTheDocument()
    expect(screen.getByText('It depends on grades.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Flashcards' })).not.toBeInTheDocument() // words and kanji only

    await user.click(screen.getByRole('button', { name: /Reading/ }))
    await user.click(await screen.findByText('奨学金を申し込む前に'))
    await user.click(screen.getByRole('button', { name: 'Show answer' }))
    expect(screen.getByText(/Answer/)).toHaveTextContent('Answer: 2. 返さない')
  })

  it('flashcards: show the answer, then the next card', async () => {
    const user = userEvent.setup()
    await renderApp('/japanese?view=cards', { api: API })
    expect(await screen.findByText('Card 1 of 3')).toBeInTheDocument()
    expect(screen.getByText('挑戦')).toBeInTheDocument()
    expect(screen.queryByText('challenge')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show answer' }))
    expect(screen.getByText('challenge')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByText('Card 2 of 3')).toBeInTheDocument()
    expect(screen.getByText('申請')).toBeInTheDocument()
    expect(screen.queryByText('application (official)')).not.toBeInTheDocument()
  })

  it("shows today's hot topics with their words", async () => {
    await renderApp('/japanese', { api: API })

    expect(await screen.findByText('大学の説明会')).toBeInTheDocument()
    expect(screen.getByText('deadline')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Read the original news/ })).toHaveAttribute('href', 'https://example.com/news')
  })

  it('the star sends guests to sign in', async () => {
    const user = userEvent.setup()
    const { router } = await renderApp('/japanese', { api: API })
    await screen.findByText('挑戦')

    await user.click(screen.getByRole('button', { name: 'Save: 挑戦' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/signin'))
    expect(router.state.location.search).toBe('?next=%2Fjapanese')
  })

  it('a student saves a word and a hot topic word with the star', async () => {
    const user = userEvent.setup()
    // A pretend server that remembers what was saved.
    const words = [saved({ id: 7, word: '申請', reading: 'しんせい', jp_item_id: 2 })]
    const { api } = await renderApp('/japanese', {
      api: {
        ...API,
        ...signedInAs(makeUser()),
        'GET /me/saved-words': () => [200, words],
        'POST /me/saved-words': ({ body }) => {
          const added = 'jp_item_id' in (body as object)
            ? saved({ id: 8 })
            : saved({ id: 9, word: '締め切り', reading: 'しめきり', source: 'hot_topic', jp_item_id: null })
          words.unshift(added)
          return [201, added]
        },
      },
    })
    await screen.findByText('挑戦')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save: 申請' })).toHaveAttribute('aria-pressed', 'true'))
    expect(screen.getByText('Saved: 1')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Review' })).toHaveAttribute('href', '/me/words')

    await user.click(screen.getByRole('button', { name: 'Save: 挑戦' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save: 挑戦' })).toHaveAttribute('aria-pressed', 'true'))
    await user.click(screen.getByRole('button', { name: 'Save: 締め切り' }))

    await waitFor(() => expect(api.calls('POST /me/saved-words')).toHaveLength(2))
    expect(api.calls('POST /me/saved-words').map((c) => c.body)).toEqual([{ jp_item_id: 1 }, { hot_topic_vocab_id: 100 }])
  })
})

describe('My page → Saved words', () => {
  const WORDS = [
    saved({ id: 1 }),
    saved({ id: 2, word: '締め切り', reading: 'しめきり', meaning_en: 'deadline', source: 'hot_topic', from_topic_title: '大学の説明会', from_date: '2026-12-06', jp_item_id: null }),
  ]

  it('lists my words with where they came from, and removes one', async () => {
    const user = userEvent.setup()
    let deleted = false
    const { api } = await renderApp('/me/words', {
      api: {
        ...signedInAs(makeUser()),
        'GET /me/saved-words': () => [200, deleted ? WORDS.slice(1) : WORDS],
        'DELETE /me/saved-words/1': () => {
          deleted = true
          return [204, null]
        },
      },
    })

    const menu = screen.getByRole('navigation', { name: 'My page' })
    expect(await within(menu).findByRole('link', { name: /Saved words\s*2/ })).toHaveAttribute('aria-current', 'page')
    expect(await screen.findByText('From the study list')).toBeInTheDocument()
    expect(screen.getByText(/From the hot topic of Dec 6, 2026/)).toBeInTheDocument()
    expect(screen.getByText('「大学の説明会」')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Remove: 挑戦' }))
    await waitFor(() => expect(screen.queryByText('挑戦')).not.toBeInTheDocument())
    expect(api.calls('DELETE /me/saved-words/1')).toHaveLength(1)
  })

  it('reviews them as flashcards', async () => {
    const user = userEvent.setup()
    await renderApp('/me/words', { api: { ...signedInAs(makeUser()), 'GET /me/saved-words': [200, WORDS] } })
    await screen.findByText('From the study list')

    await user.click(screen.getByRole('button', { name: 'Flashcards' }))

    expect(screen.getByText('Card 1 of 2')).toBeInTheDocument()
  })

  it('explains how to save words when there are none', async () => {
    await renderApp('/me/words', { api: { ...signedInAs(makeUser()), 'GET /me/saved-words': [200, []] } })

    expect(await screen.findByText(/No saved words yet/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Study Japanese' })).toHaveAttribute('href', '/japanese')
  })
})
