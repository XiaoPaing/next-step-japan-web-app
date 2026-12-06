import { BookOpen, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Alert } from '@/components/form/Alert'
import { Flashcards } from '@/components/Flashcards'
import { errorMessage } from '@/lib/errors'
import { formatDate } from '@/lib/format'
import { type SavedWord, useSavedWords, useToggleSavedWord } from '@/lib/japanese'

/** My page → Saved words (step 3.2): the words starred on the Japanese page, for review. */
export function MySavedWords() {
  const { t } = useTranslation()
  const words = useSavedWords()
  const [view, setView] = useState<'list' | 'cards'>('list')
  const list = words.data?.filter((w) => w.id > 0) // without a word still being saved

  return (
    <section aria-labelledby="saved-words">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="saved-words" className="text-3xl">
          {t('myPage.savedWords')}
        </h2>
        {list && list.length > 0 && (
          <div className="flex rounded-xl border border-line bg-white p-1" role="group" aria-label={t('jp.view')}>
            {(['list', 'cards'] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => setView(v)}
                className={'rounded-lg px-3.5 py-1.5 text-sm font-semibold ' + (view === v ? 'bg-brand-600 text-white' : 'hover:bg-page')}
              >
                {t(v === 'list' ? 'jp.list' : 'jp.flashcards')}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mt-6">
        {words.isError ? (
          <Alert tone="error">{errorMessage(words.error, t)}</Alert>
        ) : !list ? (
          <p className="text-muted">{t('common.loading')}</p>
        ) : list.length === 0 ? (
          <div className="card p-8 text-center">
            <BookOpen className="mx-auto size-10 text-brand-600" aria-hidden="true" />
            <p className="mt-3 text-muted">{t('savedWords.empty')}</p>
            <Link to="/japanese" className="btn-primary mt-5">
              {t('savedWords.browse')}
            </Link>
          </div>
        ) : view === 'cards' ? (
          <Flashcards cards={list.map((w) => ({ key: w.id, front: w.word, reading: w.reading, meaning: w.meaning_en ?? '' }))} />
        ) : (
          <ul className="space-y-3">
            {list.map((word) => (
              <SavedWordRow key={word.id} word={word} />
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

function SavedWordRow({ word }: { word: SavedWord }) {
  const { t, i18n } = useTranslation()
  const toggle = useToggleSavedWord()
  const from =
    word.source === 'hot_topic' && word.from_topic_title
      ? t('savedWords.fromTopic', { date: word.from_date ? formatDate(word.from_date, i18n.resolvedLanguage === 'ja' ? 'ja' : 'en') : '' })
      : t('savedWords.fromStudy')

  return (
    <li className="card flex items-center gap-4 p-4">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span lang="ja" className="text-xl font-bold">
            {word.word}
          </span>
          {word.reading && word.reading !== word.word && (
            <span lang="ja" className="text-sm text-muted">
              {word.reading}
            </span>
          )}
          {word.jlpt_level && <span className="chip bg-brand-50 text-brand-700">{word.jlpt_level}</span>}
        </p>
        {word.meaning_en && (
          <p lang="en" className="mt-0.5 text-sm font-semibold">
            {word.meaning_en}
          </p>
        )}
        <p className="mt-1 text-xs text-muted">
          {from}
          {word.source === 'hot_topic' && word.from_topic_title && (
            <>
              {' '}
              <span lang="ja">「{word.from_topic_title}」</span>
            </>
          )}
        </p>
      </div>
      <button
        type="button"
        onClick={() => toggle.mutate({ target: { jp_item_id: word.jp_item_id ?? 0 }, savedId: word.id })}
        aria-label={t('savedWords.remove', { word: word.word })}
        title={t('jp.unsaveTitle')}
        className="grid size-9 shrink-0 place-items-center rounded-lg border border-line text-muted hover:border-coral-500 hover:text-coral-600"
      >
        <Trash2 className="size-4" aria-hidden="true" />
      </button>
    </li>
  )
}
