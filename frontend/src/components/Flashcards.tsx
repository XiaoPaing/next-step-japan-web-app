import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'

export interface Flashcard {
  key: string | number
  /** The word or kanji, shown first */
  front: string
  /** Shown after "Show answer" */
  reading: string
  meaning: string
  /** e.g. the star button */
  action?: ReactNode
}

/**
 * Flashcards (design p.12, "Flashcards" view; also My page → Saved words).
 * One card at a time: look at the word, try to remember, then "Show answer".
 *
 * Give it a new `key` when the cards change, so it starts again at card 1.
 */
export function Flashcards({ cards, onNextPage }: { cards: Flashcard[]; onNextPage?: () => void }) {
  const { t } = useTranslation()
  const [index, setIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  if (cards.length === 0) return null

  const card = cards[Math.min(index, cards.length - 1)]
  const last = index >= cards.length - 1
  const go = (to: number) => {
    setIndex(to)
    setFlipped(false)
  }

  return (
    <div className="card p-6 sm:p-10">
      <div className="flex items-center justify-between text-sm text-muted">
        <span aria-live="polite">{t('jp.cardOf', { n: index + 1, total: cards.length })}</span>
        {card.action}
      </div>

      <div className="mt-6 flex min-h-56 flex-col items-center justify-center text-center">
        <p lang="ja" className="text-5xl font-bold sm:text-6xl">
          {card.front}
        </p>
        {flipped ? (
          <div className="mt-6 space-y-2">
            {card.reading && card.reading !== card.front && (
              <p lang="ja" className="text-xl text-muted">
                {card.reading}
              </p>
            )}
            <p lang="en" className="text-lg font-semibold">
              {card.meaning}
            </p>
          </div>
        ) : (
          <button type="button" className="btn-outline mt-8" onClick={() => setFlipped(true)}>
            {t('jp.showAnswer')}
          </button>
        )}
      </div>

      <div className="mt-8 flex items-center justify-between gap-2">
        <button type="button" className="btn-outline" onClick={() => go(index - 1)} disabled={index === 0}>
          <ChevronLeft className="size-4" aria-hidden="true" /> {t('jp.prevCard')}
        </button>
        {flipped && (
          <button type="button" className="text-sm font-semibold text-muted hover:text-ink" onClick={() => setFlipped(false)}>
            <RotateCcw className="mr-1 inline size-4" aria-hidden="true" />
            {t('jp.hideAnswer')}
          </button>
        )}
        {last && onNextPage ? (
          <button type="button" className="btn-primary" onClick={onNextPage}>
            {t('jp.nextPage')} <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        ) : (
          <button type="button" className="btn-primary" onClick={() => go(index + 1)} disabled={last}>
            {t('jp.nextCard')} <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  )
}
