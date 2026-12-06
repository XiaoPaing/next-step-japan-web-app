/** Japanese learning data (HLD M6): study items (3.1), saved words (3.2), hot topics. */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useAuth } from '@/auth/useAuth'

import { api } from './api'
import type { JlptLevel } from './types'

// ---------- Study items (GET /jp/items, /jp/summary) ----------

export const STUDY_LEVELS = ['N3', 'N2', 'N1'] as const
export type StudyLevel = (typeof STUDY_LEVELS)[number]
export const CATEGORIES = ['vocab', 'kanji', 'grammar', 'reading'] as const
export type Category = (typeof CATEGORIES)[number]

export interface VocabContent {
  word: string
  reading: string
  meaning_en: string
}
export interface KanjiContent {
  kanji: string
  meanings: string[]
  on: string[]
  kun: string[]
  strokes: number | null
}
export interface GrammarContent {
  pattern: string
  meaning_en: string
  formation: string
  examples: { ja: string; en: string }[]
}
export interface ReadingContent {
  title_en: string
  text_ja: string
  words: { word: string; reading: string; meaning_en: string }[]
  questions: { question_ja: string; choices: string[]; answer: number }[]
}

interface ItemBase {
  id: number
  level: JlptLevel
  title: string
  source: string | null
}
/** One study item; `category` tells which kind of content it has. */
export type JpItem =
  | (ItemBase & { category: 'vocab'; content: VocabContent })
  | (ItemBase & { category: 'kanji'; content: KanjiContent })
  | (ItemBase & { category: 'grammar'; content: GrammarContent })
  | (ItemBase & { category: 'reading'; content: ReadingContent })

export interface Page<T> {
  items: T[]
  total: number
  page: number
  per_page: number
}

export interface LevelSummary {
  level: JlptLevel
  counts: Record<Category, number>
}

export function useJpSummary() {
  return useQuery({
    queryKey: ['jp', 'summary'],
    queryFn: ({ signal }) => api.get<LevelSummary[]>('/jp/summary', signal),
    staleTime: 60 * 60_000, // changes only when the data files change
  })
}

export function useJpItems(params: { level: StudyLevel; category: Category; page: number; perPage: number }) {
  const query = new URLSearchParams({
    level: params.level,
    category: params.category,
    page: String(params.page),
    per_page: String(params.perPage),
  })
  return useQuery({
    queryKey: ['jp', 'items', params],
    queryFn: ({ signal }) => api.get<Page<JpItem>>(`/jp/items?${query}`, signal),
    staleTime: 60 * 60_000,
    placeholderData: keepPreviousData, // keep the old page on screen while the next one loads
  })
}

// ---------- Saved words (/me/saved-words) ----------

export interface SavedWord {
  id: number
  word: string
  reading: string
  meaning_en: string | null
  jlpt_level: JlptLevel | null
  source: 'study' | 'hot_topic'
  from_topic_title: string | null
  from_date: string | null
  jp_item_id: number | null
  saved_at: string
}

/** What a star button saves: a study item, or a word of a hot topic. */
export type SaveTarget = { jp_item_id: number } | { hot_topic_vocab_id: number; word: string; reading: string | null }

const SAVED = ['saved-words'] as const

export function useSavedWords() {
  const { status } = useAuth()
  return useQuery({
    queryKey: SAVED,
    queryFn: ({ signal }) => api.get<SavedWord[]>('/me/saved-words', signal),
    enabled: status === 'signedIn',
    staleTime: 5 * 60_000,
  })
}

/** The id of my saved copy of this item or word, if I saved it. */
export function savedIdFor(words: SavedWord[] | undefined, target: SaveTarget): number | undefined {
  if (!words) return undefined
  const found =
    'jp_item_id' in target
      ? words.find((w) => w.jp_item_id === target.jp_item_id)
      : words.find((w) => w.word === target.word && w.reading === (target.reading ?? ''))
  return found?.id
}

/**
 * Save or remove a word. The star changes at once (optimistic update), and
 * changes back if the server says no.
 */
export function useToggleSavedWord() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ target, savedId }: { target: SaveTarget; savedId?: number }) => {
      if (savedId) await api.delete(`/me/saved-words/${savedId}`)
      else
        await api.post(
          '/me/saved-words',
          'jp_item_id' in target ? { jp_item_id: target.jp_item_id } : { hot_topic_vocab_id: target.hot_topic_vocab_id },
        )
    },
    onMutate: async ({ target, savedId }) => {
      await queryClient.cancelQueries({ queryKey: SAVED })
      const before = queryClient.getQueryData<SavedWord[]>(SAVED)
      queryClient.setQueryData<SavedWord[]>(SAVED, (words = []) => {
        if (savedId) return words.filter((w) => w.id !== savedId)
        // A placeholder until the refetch brings the real copy (id below 0).
        const placeholder: SavedWord = {
          id: -Date.now(),
          word: 'word' in target ? target.word : '',
          reading: 'reading' in target ? (target.reading ?? '') : '',
          meaning_en: null,
          jlpt_level: null,
          source: 'jp_item_id' in target ? 'study' : 'hot_topic',
          from_topic_title: null,
          from_date: null,
          jp_item_id: 'jp_item_id' in target ? target.jp_item_id : null,
          saved_at: new Date().toISOString(),
        }
        return [placeholder, ...words]
      })
      return { before }
    },
    onError: (_error, _vars, context) => queryClient.setQueryData(SAVED, context?.before),
    onSettled: () => queryClient.invalidateQueries({ queryKey: SAVED }),
  })
}

// ---------- Hot topics ----------

export interface HotTopicVocab {
  id: number
  word: string
  reading: string | null
  meaning_en: string | null
  jlpt_level: JlptLevel | null
}

export interface HotTopic {
  id: number
  topic_date: string
  position: number
  title_ja: string
  summary_ja: string
  source_url: string
  /** Who published the news, for the credit line, e.g. "文部科学省 (MEXT)" */
  source_name: string
  vocab: HotTopicVocab[]
}

export function useHotTopics() {
  return useQuery({
    queryKey: ['jp', 'hot-topics'],
    queryFn: ({ signal }) => api.get<HotTopic[]>('/jp/hot-topics', signal),
    staleTime: 10 * 60_000,
  })
}

/** The level most of a topic's words have, e.g. "N2" (for the "N2 level" chip). */
export function topicLevel(topic: HotTopic): JlptLevel | null {
  const counts = new Map<JlptLevel, number>()
  for (const v of topic.vocab) if (v.jlpt_level) counts.set(v.jlpt_level, (counts.get(v.jlpt_level) ?? 0) + 1)
  let best: JlptLevel | null = null
  for (const [level, count] of counts) if (!best || count > (counts.get(best) ?? 0)) best = level
  return best
}

/**
 * "今日の単語" on the landing page: one word a day from a small built-in list,
 * the same for everyone on the same day. Phase 3 can take it from the study data.
 */
const WORDS: { word: string; reading: string; meaning: string; level: JlptLevel }[] = [
  { word: '挑戦', reading: 'ちょうせん', meaning: 'challenge · attempt', level: 'N2' },
  { word: '締め切り', reading: 'しめきり', meaning: 'deadline', level: 'N2' },
  { word: '奨学金', reading: 'しょうがくきん', meaning: 'scholarship', level: 'N2' },
  { word: '準備', reading: 'じゅんび', meaning: 'preparation', level: 'N3' },
  { word: '経験', reading: 'けいけん', meaning: 'experience', level: 'N3' },
  { word: '提出', reading: 'ていしゅつ', meaning: 'submission', level: 'N2' },
  { word: '募集', reading: 'ぼしゅう', meaning: 'recruitment · call for applications', level: 'N2' },
  { word: '面接', reading: 'めんせつ', meaning: 'interview', level: 'N3' },
  { word: '懸念', reading: 'けねん', meaning: 'concern · worry', level: 'N1' },
  { word: '将来', reading: 'しょうらい', meaning: 'future', level: 'N3' },
]

export function wordOfTheDay(today = new Date()) {
  const day = Math.floor((today.getTime() + 9 * 3600_000) / 86_400_000) // days since 1970, Japan time
  return WORDS[day % WORDS.length]
}
