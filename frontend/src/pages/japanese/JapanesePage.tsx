import { ArrowUpRight, Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'

import { useAuth } from '@/auth/useAuth'
import { Alert } from '@/components/form/Alert'
import { type Flashcard, Flashcards } from '@/components/Flashcards'
import { Pagination } from '@/components/Pagination'
import { SaveWordButton } from '@/components/SaveWordButton'
import { errorMessage } from '@/lib/errors'
import {
  CATEGORIES,
  type Category,
  type HotTopic,
  type JpItem,
  STUDY_LEVELS,
  type StudyLevel,
  useHotTopics,
  useJpItems,
  useJpSummary,
  useSavedWords,
} from '@/lib/japanese'

const PER_PAGE = 12
/** The Japanese names on the tabs (design p.12: "語彙 Vocab"). */
const CATEGORY_JA: Record<Category, string> = { vocab: '語彙', kanji: '漢字', grammar: '文法', reading: '読解' }

/**
 * Japanese page (design p.12, step 3.2). Guests can study everything; signing in
 * lets you save words (the star). Everything you choose is kept in the address,
 * e.g. /japanese?level=N2&category=kanji&view=cards&page=2, so links work.
 */
export function JapanesePage() {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()

  const userLevel = STUDY_LEVELS.find((l) => l === user?.jlpt_level)
  const level = STUDY_LEVELS.find((l) => l === params.get('level')) ?? userLevel ?? 'N2'
  const category = CATEGORIES.find((c) => c === params.get('category')) ?? 'vocab'
  const canFlip = category === 'vocab' || category === 'kanji'
  const view = canFlip && params.get('view') === 'cards' ? 'cards' : 'list'
  const page = Math.max(1, Number(params.get('page')) || 1)

  const summary = useJpSummary()
  const counts = summary.data?.find((s) => s.level === level)?.counts
  const items = useJpItems({ level, category, page, perPage: PER_PAGE })

  /** Change some choices; going to another level or category starts at page 1. */
  function choose(change: { level?: StudyLevel; category?: Category; view?: string; page?: number }) {
    const next = new URLSearchParams(params)
    if (change.level) next.set('level', change.level)
    if (change.category) next.set('category', change.category)
    if (change.view) next.set('view', change.view)
    if (change.level || change.category) next.delete('page')
    if (change.page) next.set('page', String(change.page))
    setParams(next, { replace: !change.page })
  }

  const categoryName = (c: Category) => t(`jp.cat.${c}`)
  const total = items.data?.total ?? 0
  const from = total === 0 ? 0 : (page - 1) * PER_PAGE + 1
  const to = Math.min(page * PER_PAGE, total)

  return (
    <>
      <section className="bg-navy-900 py-10 text-white">
        <div className="container-page flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-coral-500">{t('jp.eyebrow')}</p>
            <h1 className="mt-2 text-3xl sm:text-4xl">{t('jp.title', { level })}</h1>
            <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label={t('jp.categories')}>
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={category === c}
                  onClick={() => choose({ category: c })}
                  className={
                    'rounded-xl border px-3.5 py-2 text-sm font-bold transition-colors ' +
                    (category === c ? 'border-white bg-white text-ink' : 'border-white/20 hover:bg-white/10')
                  }
                >
                  <span lang="ja">{CATEGORY_JA[c]}</span>
                  {i18n.resolvedLanguage !== 'ja' && <span className="ml-1">{categoryName(c)}</span>}
                  {counts && <span className="ml-1.5 text-xs font-normal opacity-70">{counts[c]}</span>}
                </button>
              ))}
            </div>
          </div>
          <div className="flex gap-2" role="group" aria-label={t('jp.levels')}>
            {STUDY_LEVELS.map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={level === l}
                onClick={() => choose({ level: l })}
                className={
                  'rounded-xl border px-5 py-2.5 text-sm font-bold transition-colors ' +
                  (level === l ? 'border-coral-700 bg-coral-700' : 'border-white/20 hover:bg-white/10')
                }
              >
                {l}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="container-page grid gap-8 py-8 lg:grid-cols-[1fr_340px]">
        <section aria-labelledby="study-heading" className="min-w-0">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="study-heading" className="text-xl">
                {categoryName(category)} · {level}
              </h2>
              {items.data && <p className="text-sm text-muted">{t('jp.showing', { from, to, total })}</p>}
            </div>
            {canFlip && (
              <div className="flex rounded-xl border border-line bg-white p-1" role="group" aria-label={t('jp.view')}>
                {(['list', 'cards'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={view === v}
                    onClick={() => choose({ view: v })}
                    className={'rounded-lg px-3.5 py-1.5 text-sm font-semibold ' + (view === v ? 'bg-brand-600 text-white' : 'hover:bg-page')}
                  >
                    {t(v === 'list' ? 'jp.list' : 'jp.flashcards')}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4">
            {items.isError ? (
              <Alert tone="error">{errorMessage(items.error, t)}</Alert>
            ) : !items.data ? (
              <p className="py-10 text-center text-muted">{t('common.loading')}</p>
            ) : items.data.items.length === 0 ? (
              <p className="card p-8 text-center text-muted">{t('jp.empty')}</p>
            ) : view === 'cards' ? (
              <Flashcards
                key={`${level}-${category}-${page}`}
                cards={items.data.items.map(toFlashcard)}
                onNextPage={to < total ? () => choose({ page: page + 1 }) : undefined}
              />
            ) : (
              <ItemList items={items.data.items} />
            )}
          </div>

          {view === 'list' && <Pagination page={page} total={total} perPage={PER_PAGE} onPage={(p) => choose({ page: p })} />}

          <p className="mt-6 text-xs text-muted">
            {t('jp.note')}{' '}
            <Link to="/about" className="font-semibold text-brand-600 hover:underline">
              {t('nav.about')}
            </Link>
          </p>
        </section>

        <aside className="min-w-0 space-y-4">
          <HotTopics />
          <SavedCard />
        </aside>
      </div>
    </>
  )
}

// ---------- The study list ----------

function toFlashcard(item: JpItem): Flashcard {
  if (item.category === 'kanji') {
    const c = item.content
    return {
      key: item.id,
      front: c.kanji,
      reading: [...c.on, ...c.kun].join('、'),
      meaning: c.meanings.join('; '),
      action: <SaveWordButton target={{ jp_item_id: item.id }} word={c.kanji} />,
    }
  }
  const c = item.category === 'vocab' ? item.content : { word: item.title, reading: '', meaning_en: '' }
  return {
    key: item.id,
    front: c.word,
    reading: c.reading,
    meaning: c.meaning_en,
    action: <SaveWordButton target={{ jp_item_id: item.id }} word={c.word} />,
  }
}

function ItemList({ items }: { items: JpItem[] }) {
  const wide = items[0]?.category === 'grammar' || items[0]?.category === 'reading'
  return (
    <ul className={wide ? 'space-y-4' : 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3'}>
      {items.map((item) => (
        <li key={item.id} className="card p-5">
          <ItemCard item={item} />
        </li>
      ))}
    </ul>
  )
}

function ItemCard({ item }: { item: JpItem }) {
  const { t } = useTranslation()
  switch (item.category) {
    case 'vocab': {
      const c = item.content
      return (
        <>
          <div className="flex items-start justify-between gap-2">
            <div lang="ja" className="min-w-0">
              <p className="text-2xl font-bold break-words">{c.word}</p>
              {c.reading && c.reading !== c.word && <p className="text-sm text-muted">{c.reading}</p>}
            </div>
            <SaveWordButton target={{ jp_item_id: item.id }} word={c.word} />
          </div>
          <p lang="en" className="mt-3 border-t border-line pt-3 text-sm font-semibold">{c.meaning_en}</p>
        </>
      )
    }
    case 'kanji': {
      const c = item.content
      return (
        <>
          <div className="flex items-start justify-between gap-2">
            <p lang="ja" className="text-4xl font-bold">
              {c.kanji}
            </p>
            <SaveWordButton target={{ jp_item_id: item.id }} word={c.kanji} />
          </div>
          <p lang="en" className="mt-2 text-sm font-semibold">{c.meanings.join(', ')}</p>
          <dl className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
            {c.on.length > 0 && (
              <div className="flex gap-2">
                <dt className="w-16 shrink-0 text-muted">{t('jp.on')}</dt>
                <dd lang="ja">{c.on.join('、')}</dd>
              </div>
            )}
            {c.kun.length > 0 && (
              <div className="flex gap-2">
                <dt className="w-16 shrink-0 text-muted">{t('jp.kun')}</dt>
                <dd lang="ja">{c.kun.join('、')}</dd>
              </div>
            )}
            {c.strokes && (
              <div className="flex gap-2">
                <dt className="w-16 shrink-0 text-muted">{t('jp.strokesLabel')}</dt>
                <dd>{c.strokes}</dd>
              </div>
            )}
          </dl>
        </>
      )
    }
    case 'grammar': {
      const c = item.content
      return (
        <>
          <p lang="ja" className="text-xl font-bold">
            {c.pattern}
          </p>
          <p lang="en" className="mt-1 font-semibold">{c.meaning_en}</p>
          {c.formation && (
            <p className="mt-2 text-sm text-muted">
              {t('jp.formation')}: <span lang="ja">{c.formation}</span>
            </p>
          )}
          <ul className="mt-3 space-y-2 border-t border-line pt-3 text-sm">
            {c.examples.map((e) => (
              <li key={e.ja}>
                <p lang="ja">{e.ja}</p>
                {e.en && (
                  <p lang="en" className="text-muted">
                    {e.en}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </>
      )
    }
    case 'reading':
      return <ReadingCard title={item.title} content={item.content} />
  }
}

function ReadingCard({ title, content }: { title: string; content: Extract<JpItem, { category: 'reading' }>['content'] }) {
  const { t } = useTranslation()
  const [answers, setAnswers] = useState<Record<number, boolean>>({})
  return (
    <details className="group">
      <summary className="cursor-pointer list-none">
        <p lang="ja" className="text-xl font-bold">
          {title}
        </p>
        {content.title_en && (
          <p lang="en" className="text-sm text-muted">
            {content.title_en}
          </p>
        )}
        <span className="mt-2 inline-block text-sm font-semibold text-brand-600 group-open:hidden">{t('jp.readText')}</span>
      </summary>
      <p lang="ja" className="mt-4 leading-loose">
        {content.text_ja}
      </p>
      {content.words.length > 0 && (
        <>
          <h3 className="mt-5 text-sm font-bold">{t('jp.words')}</h3>
          <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
            {content.words.map((w) => (
              <li key={w.word}>
                <span lang="ja" className="font-semibold">
                  {w.word}
                </span>{' '}
                <span lang="ja" className="text-muted">
                  {w.reading}
                </span>{' '}
                · <span lang="en">{w.meaning_en}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {content.questions.length > 0 && (
        <>
          <h3 className="mt-5 text-sm font-bold">{t('jp.questions')}</h3>
          <ol className="mt-2 space-y-3 text-sm">
            {content.questions.map((q, i) => (
              <li key={q.question_ja}>
                <p lang="ja" className="font-semibold">
                  {i + 1}. {q.question_ja}
                </p>
                <ol lang="ja" className="mt-1 list-inside list-decimal text-muted">
                  {q.choices.map((choice) => (
                    <li key={choice}>{choice}</li>
                  ))}
                </ol>
                {answers[i] ? (
                  <p className="mt-1 font-semibold text-emerald-700">
                    {t('jp.answer')}: <span lang="ja">{q.answer + 1}. {q.choices[q.answer]}</span>
                  </p>
                ) : (
                  <button type="button" className="mt-1 text-sm font-semibold text-brand-600 hover:underline" onClick={() => setAnswers({ ...answers, [i]: true })}>
                    {t('jp.showAnswer')}
                  </button>
                )}
              </li>
            ))}
          </ol>
        </>
      )}
    </details>
  )
}

// ---------- Sidebar ----------

function HotTopics() {
  const { t } = useTranslation()
  const topics = useHotTopics()
  const [open, setOpen] = useState(0) // the first topic starts open

  return (
    <section aria-labelledby="hot-topics">
      <h2 id="hot-topics" className="text-lg">
        {t('home.jp.hotTopics')} <span className="text-sm font-normal text-muted" lang="ja">今日のトピック</span>
      </h2>
      {!topics.data || topics.data.length === 0 ? (
        <p className="card mt-3 p-5 text-sm text-muted">{topics.isPending ? t('common.loading') : t('home.jp.noTopics')}</p>
      ) : (
        <ol className="mt-3 space-y-3">
          {topics.data.map((topic, i) => (
            <li key={topic.id} className="card p-4">
              <TopicPanel topic={topic} open={open === i} onToggle={() => setOpen(open === i ? -1 : i)} />
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

function TopicPanel({ topic, open, onToggle }: { topic: HotTopic; open: boolean; onToggle: () => void }) {
  const { t } = useTranslation()
  const panelId = `topic-${topic.id}`
  return (
    <>
      <button type="button" className="flex w-full items-start gap-3 text-left" aria-expanded={open} aria-controls={panelId} onClick={onToggle}>
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-coral-100 text-sm font-bold">{topic.position}</span>
        <span className="min-w-0 flex-1">
          <span lang="ja" className="block font-bold">
            {topic.title_ja}
          </span>
          <span className="text-xs text-muted">
            {t('home.jp.words', { count: topic.vocab.length })} · {t('jp.fromNews')}
          </span>
        </span>
        {open ? <Minus className="size-4 shrink-0 text-brand-600" aria-hidden="true" /> : <Plus className="size-4 shrink-0 text-brand-600" aria-hidden="true" />}
      </button>
      {open && (
        <div id={panelId} className="mt-3">
          <p lang="ja" className="text-sm text-muted">
            {topic.summary_ja}
          </p>
          <ul className="mt-3 space-y-2">
            {topic.vocab.map((v) => (
              <li key={v.id} className="flex items-center gap-2 rounded-xl bg-page px-3 py-2 text-sm">
                {/* The word and reading never shrink (kanji broke onto separate lines at 360 px);
                    only the meaning gets shorter, with "…". */}
                <span lang="ja" className="shrink-0 font-bold">
                  {v.word}
                </span>
                {v.reading && v.reading !== v.word && (
                  <span lang="ja" className="shrink-0 text-xs text-muted">
                    {v.reading}
                  </span>
                )}
                <span lang="en" className="ml-auto min-w-0 truncate text-right">
                  {v.meaning_en}
                </span>
                {v.jlpt_level && <span className="chip bg-brand-50 text-brand-700">{v.jlpt_level}</span>}
                <SaveWordButton size="sm" target={{ hot_topic_vocab_id: v.id, word: v.word, reading: v.reading }} word={v.word} />
              </li>
            ))}
          </ul>
          <a href={topic.source_url} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline">
            {t('jp.readNews')} <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </a>
          <p className="mt-1 text-xs text-muted">{t('jp.credit', { name: topic.source_name })}</p>
        </div>
      )}
    </>
  )
}

function SavedCard() {
  const { t } = useTranslation()
  const { status } = useAuth()
  const words = useSavedWords()

  if (status !== 'signedIn') {
    return (
      <div className="rounded-2xl bg-coral-50 p-5 text-sm">
        <p>{t('jp.signInCard')}</p>
        <Link to="/signin?next=%2Fjapanese" className="btn-primary mt-3">
          {t('auth.signIn')}
        </Link>
      </div>
    )
  }
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-coral-50 p-5">
      <div>
        <p className="font-bold">{t('jp.savedCount', { count: words.data?.length ?? 0 })}</p>
        <p className="text-xs text-muted">{t('jp.savedNote')}</p>
      </div>
      <Link to="/me/words" className="btn-primary bg-navy-900 hover:bg-navy-900/90">
        {t('jp.review')}
      </Link>
    </div>
  )
}
