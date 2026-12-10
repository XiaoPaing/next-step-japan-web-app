import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, Plus, RefreshCw, Sparkles, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Alert } from '@/components/form/Alert'
import { type AdminHotTopic, type AdminTopicWord, useAdminHotTopics } from '@/lib/admin'
import { api } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import type { JlptLevel } from '@/lib/types'

import { AdminPage } from './AdminBits'

const MAX_TOPICS = 3
const LEVELS: JlptLevel[] = ['N1', 'N2', 'N3', 'N4', 'N5']
const input =
  'w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100'

/** Today in Japan, "2026-12-07" */
function todayJapan(): string {
  return new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)
}

/**
 * Admin → Hot topics (HLD F5, step 3.3). Each day has up to 3 topics.
 * At 05:00 JST the AI drafts them (if switched on); an admin checks, edits and
 * publishes. Drafts nobody checked are published at 07:00. Without AI, admins
 * write the topics here by hand.
 */
export function AdminHotTopicsPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [date, setDate] = useState(todayJapan)
  const [adding, setAdding] = useState(false)
  const day = useAdminHotTopics(date)

  const generate = useMutation({
    mutationFn: () => api.post<{ ok: boolean; created: number; message: string }>('/admin/hot-topics/generate', { date }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin'] }),
  })

  const topics = day.data?.topics ?? []
  // AI_PROVIDER=github: GitHub Actions calls Gemini (Google refuses our server's
  // location). Admins start it on GitHub; it always drafts TODAY's topics.
  const onGithub = day.data?.ai_provider === 'github' && day.data.workflow_url
  const aiOff = day.data && !day.data.ai_enabled && !onGithub
  return (
    <AdminPage>
      <h1 className="text-3xl">{t('admin.nav.hotTopics')}</h1>
      <p className="mt-2 max-w-3xl text-muted">{t('admin.hotTopics.intro')}</p>

      <div className="mt-6 flex flex-wrap items-end gap-4">
        <div>
          <label htmlFor="topic-date" className="mb-1.5 block text-sm font-semibold">
            {t('admin.hotTopics.date')}
          </label>
          <input
            id="topic-date"
            type="date"
            className={input}
            value={date}
            onChange={(e) => {
              if (e.target.value) setDate(e.target.value)
              setAdding(false)
              generate.reset()
            }}
          />
        </div>
        {day.data?.ai_enabled && topics.length === 0 && (
          <button type="button" className="btn-primary" onClick={() => generate.mutate()} disabled={generate.isPending}>
            <Sparkles className="size-4" aria-hidden="true" />
            {generate.isPending ? t('admin.hotTopics.generating') : t('admin.hotTopics.generate')}
          </button>
        )}
        {onGithub && topics.length === 0 && date === todayJapan() && (
          <a href={day.data!.workflow_url!} target="_blank" rel="noreferrer" className="btn-primary">
            <Sparkles className="size-4" aria-hidden="true" /> {t('admin.hotTopics.generateOnGithub')}
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
        )}
        {onGithub && (
          <button type="button" className="btn-outline" onClick={() => void day.refetch()} disabled={day.isFetching}>
            <RefreshCw className={'size-4' + (day.isFetching ? ' animate-spin' : '')} aria-hidden="true" />
            {t('admin.hotTopics.refresh')}
          </button>
        )}
        {topics.length < MAX_TOPICS && !adding && (
          <button type="button" className="btn-outline" onClick={() => setAdding(true)}>
            <Plus className="size-4" aria-hidden="true" /> {t('admin.hotTopics.add')}
          </button>
        )}
      </div>

      <div className="mt-4 space-y-3">
        {aiOff && <p className="text-sm text-muted">{t('admin.hotTopics.aiOff')}</p>}
        {onGithub && topics.length === 0 && date === todayJapan() && (
          <p className="max-w-3xl text-sm text-muted">{t('admin.hotTopics.githubHint')}</p>
        )}
        {generate.data && (
          <Alert tone={generate.data.ok && generate.data.created > 0 ? 'success' : 'error'}>{generate.data.message}</Alert>
        )}
        {generate.isError && <Alert tone="error">{errorMessage(generate.error, t)}</Alert>}
        {day.isError && <Alert tone="error">{errorMessage(day.error, t)}</Alert>}
      </div>

      <div className="mt-6 space-y-6">
        {day.isPending && <p className="text-muted">{t('common.loading')}</p>}
        {day.data && topics.length === 0 && !adding && <p className="card p-6 text-muted">{t('admin.hotTopics.none')}</p>}
        {topics.map((topic) => (
          <TopicEditor key={`${topic.id}-${topic.status}`} date={date} topic={topic} />
        ))}
        {adding && <TopicEditor date={date} onDone={() => setAdding(false)} />}
      </div>
    </AdminPage>
  )
}

type Draft = Pick<AdminHotTopic, 'title_ja' | 'summary_ja' | 'source_url'> & { vocab: AdminTopicWord[] }

const EMPTY_WORD: AdminTopicWord = { word: '', reading: '', meaning_en: '', jlpt_level: null }

/** One topic's form. Without `topic` it writes a new one. */
function TopicEditor({ date, topic, onDone }: { date: string; topic?: AdminHotTopic; onDone?: () => void }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<Draft>(() => ({
    title_ja: topic?.title_ja ?? '',
    summary_ja: topic?.summary_ja ?? '',
    source_url: topic?.source_url ?? '',
    vocab: topic?.vocab.length
      ? topic.vocab.map((w) => ({ word: w.word, reading: w.reading, meaning_en: w.meaning_en, jlpt_level: w.jlpt_level }))
      : [{ ...EMPTY_WORD }],
  }))
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [saved, setSaved] = useState(false)

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin'] })
    void queryClient.invalidateQueries({ queryKey: ['jp', 'hot-topics'] })
  }
  const body = () => ({
    ...draft,
    vocab: draft.vocab
      .filter((w) => w.word.trim())
      .map((w) => ({ word: w.word.trim(), reading: w.reading || null, meaning_en: w.meaning_en || null, jlpt_level: w.jlpt_level })),
  })

  const save = useMutation({
    mutationFn: () =>
      topic ? api.patch(`/admin/hot-topics/${topic.id}`, body()) : api.post('/admin/hot-topics', { ...body(), topic_date: date }),
    onSuccess: () => {
      setSaved(true)
      refresh()
      onDone?.()
    },
  })
  const action = useMutation({
    mutationFn: (what: 'publish' | 'unpublish' | 'delete') =>
      what === 'delete' ? api.delete(`/admin/hot-topics/${topic!.id}`) : api.post(`/admin/hot-topics/${topic!.id}/${what}`),
    onSuccess: refresh,
  })

  const id = topic ? `topic-${topic.id}` : 'topic-new'
  const setWord = (index: number, change: Partial<AdminTopicWord>) => {
    setSaved(false)
    setDraft({ ...draft, vocab: draft.vocab.map((w, i) => (i === index ? { ...w, ...change } : w)) })
  }
  const edit = (change: Partial<Draft>) => {
    setSaved(false)
    setDraft({ ...draft, ...change })
  }

  return (
    <section className="card p-5 sm:p-6" aria-labelledby={`${id}-heading`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={`${id}-heading`} className="text-lg">
          {topic ? t('admin.hotTopics.topicN', { n: topic.position }) : t('admin.hotTopics.newTopic')}
        </h2>
        {topic && (
          <span className={'chip ' + (topic.status === 'published' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700')}>
            {t(`admin.status.${topic.status}`)}
          </span>
        )}
      </div>

      <form
        className="mt-4 space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          save.mutate()
        }}
      >
        <div>
          <label htmlFor={`${id}-title`} className="mb-1.5 block text-sm font-semibold">
            {t('admin.hotTopics.title')}
          </label>
          <input id={`${id}-title`} lang="ja" className={input} required maxLength={200} value={draft.title_ja} onChange={(e) => edit({ title_ja: e.target.value })} />
        </div>
        <div>
          <label htmlFor={`${id}-summary`} className="mb-1.5 block text-sm font-semibold">
            {t('admin.hotTopics.summary')}
          </label>
          <textarea
            id={`${id}-summary`}
            lang="ja"
            className={input}
            rows={3}
            required
            maxLength={1000}
            value={draft.summary_ja}
            onChange={(e) => edit({ summary_ja: e.target.value })}
          />
          <p className="mt-1 text-xs text-muted">{t('admin.hotTopics.summaryHint')}</p>
        </div>
        <div>
          <label htmlFor={`${id}-source`} className="mb-1.5 block text-sm font-semibold">
            {t('admin.hotTopics.source')}
          </label>
          <div className="flex gap-2">
            <input
              id={`${id}-source`}
              type="url"
              className={input}
              required
              placeholder="https://"
              value={draft.source_url}
              onChange={(e) => edit({ source_url: e.target.value })}
            />
            {draft.source_url.startsWith('http') && (
              <a href={draft.source_url} target="_blank" rel="noreferrer" className="btn-outline shrink-0" aria-label={t('admin.hotTopics.openSource')}>
                <ExternalLink className="size-4" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>

        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">{t('admin.hotTopics.words')}</legend>
          <div className="space-y-2">
            {draft.vocab.map((w, i) => (
              <div key={i} className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_1.5fr_90px_auto]">
                <input lang="ja" className={input} aria-label={t('admin.hotTopics.word', { n: i + 1 })} placeholder="締め切り" value={w.word} onChange={(e) => setWord(i, { word: e.target.value })} />
                <input lang="ja" className={input} aria-label={t('admin.hotTopics.reading', { n: i + 1 })} placeholder="しめきり" value={w.reading ?? ''} onChange={(e) => setWord(i, { reading: e.target.value })} />
                <input lang="en" className={input} aria-label={t('admin.hotTopics.meaning', { n: i + 1 })} placeholder="deadline" value={w.meaning_en ?? ''} onChange={(e) => setWord(i, { meaning_en: e.target.value })} />
                <select className={input} aria-label={t('admin.hotTopics.level', { n: i + 1 })} value={w.jlpt_level ?? ''} onChange={(e) => setWord(i, { jlpt_level: (e.target.value || null) as JlptLevel | null })}>
                  <option value="">–</option>
                  {LEVELS.map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn-outline px-3"
                  aria-label={t('admin.hotTopics.removeWord', { n: i + 1 })}
                  onClick={() => edit({ vocab: draft.vocab.filter((_, j) => j !== i) })}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
          {draft.vocab.length < 15 && (
            <button type="button" className="mt-2 text-sm font-semibold text-brand-600 hover:underline" onClick={() => edit({ vocab: [...draft.vocab, { ...EMPTY_WORD }] })}>
              + {t('admin.hotTopics.addWord')}
            </button>
          )}
        </fieldset>

        {(save.isError || action.isError) && <Alert tone="error">{errorMessage(save.error ?? action.error, t)}</Alert>}
        {saved && !save.isError && topic && <Alert tone="success">{t('admin.hotTopics.saved')}</Alert>}

        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <button type="submit" className="btn-primary" disabled={save.isPending}>
            {t('admin.hotTopics.save')}
          </button>
          {topic &&
            (topic.status === 'draft' ? (
              <button type="button" className="btn-outline" onClick={() => action.mutate('publish')} disabled={action.isPending}>
                {t('admin.hotTopics.publish')}
              </button>
            ) : (
              <button type="button" className="btn-outline" onClick={() => action.mutate('unpublish')} disabled={action.isPending}>
                {t('admin.hotTopics.unpublish')}
              </button>
            ))}
          {!topic && (
            <button type="button" className="btn-outline" onClick={onDone}>
              {t('common.cancel')}
            </button>
          )}
          {topic &&
            (confirmDelete ? (
              <button type="button" className="ml-auto font-semibold text-coral-800 hover:underline" onClick={() => action.mutate('delete')}>
                {t('admin.hotTopics.reallyDelete')}
              </button>
            ) : (
              <button type="button" className="ml-auto text-sm font-semibold text-muted hover:text-coral-800" onClick={() => setConfirmDelete(true)}>
                {t('admin.hotTopics.delete')}
              </button>
            ))}
        </div>
      </form>
    </section>
  )
}
