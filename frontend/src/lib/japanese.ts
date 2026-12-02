/** Japanese learning data (HLD M6). Phase 3 adds study items and saved words. */
import { useQuery } from '@tanstack/react-query'

import { api } from './api'
import type { JlptLevel } from './types'

export interface HotTopicVocab {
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
