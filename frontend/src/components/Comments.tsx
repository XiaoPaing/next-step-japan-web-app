import { MessageSquare } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'

import { useAuth } from '@/auth/useAuth'
import { Alert } from '@/components/form/Alert'
import {
  type Comment,
  COMMENT_MAX,
  type CommentTarget,
  REPORT_MAX,
  useCommentActions,
  useComments,
} from '@/lib/comments'
import { errorMessage } from '@/lib/errors'
import { formatDate, formatNumber } from '@/lib/format'

const box =
  'w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100'

interface Tab {
  target: CommentTarget
  id: number
  label: string
}

/**
 * Student comments (design p.7–8, HLD F6). On a school page with a major open,
 * a switch chooses between comments on the school and on that major.
 */
export function Comments({ tabs }: { tabs: Tab[] }) {
  const { t } = useTranslation()
  const [chosen, setChosen] = useState(0)
  const tab = tabs[Math.min(chosen, tabs.length - 1)]

  return (
    <section aria-labelledby="comments" className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="size-5 text-muted" aria-hidden="true" />
          <h2 id="comments" className="text-lg font-bold">
            {t('schoolDetail.comments')}
          </h2>
        </div>
        {tabs.length > 1 && (
          <div className="flex rounded-xl bg-page p-1 text-sm" role="group" aria-label={t('comments.about')}>
            {tabs.map((item, index) => (
              <button
                key={item.target}
                type="button"
                aria-pressed={item === tab}
                aria-label={t('comments.on', { name: item.label })}
                onClick={() => setChosen(index)}
                className={
                  'max-w-48 truncate rounded-lg px-3 py-1.5 font-semibold ' +
                  (item === tab ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink')
                }
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </div>
      {/* key: a fresh form and list for each school / major */}
      <CommentThread key={`${tab.target}-${tab.id}`} target={tab.target} id={tab.id} />
    </section>
  )
}

function CommentThread({ target, id }: { target: CommentTarget; id: number }) {
  const { t } = useTranslation()
  const comments = useComments(target, id)
  const items = comments.data?.pages.flatMap((page) => page.items) ?? []

  return (
    <>
      <CommentForm target={target} id={id} />
      {comments.isError && <Alert tone="error">{errorMessage(comments.error, t)}</Alert>}
      {comments.isPending ? (
        <p className="mt-5 text-sm text-muted">{t('common.loading')}</p>
      ) : items.length === 0 ? (
        <p className="mt-5 text-sm text-muted">{t('comments.none')}</p>
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {items.map((comment) => (
            <CommentItem key={comment.id} comment={comment} target={target} id={id} />
          ))}
        </ul>
      )}
      {comments.hasNextPage && (
        <button
          type="button"
          className="mt-3 text-sm font-semibold text-brand-600 hover:underline"
          onClick={() => void comments.fetchNextPage()}
          disabled={comments.isFetchingNextPage}
        >
          {t('comments.more')}
        </button>
      )}
    </>
  )
}

function CommentForm({ target, id }: { target: CommentTarget; id: number }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  const { status, user } = useAuth()
  const location = useLocation()
  const { post } = useCommentActions(target, id)
  const [body, setBody] = useState('')

  if (status !== 'signedIn') {
    return (
      <p className="mt-4 rounded-xl bg-page px-4 py-3 text-sm">
        <Link to={`/signin?next=${encodeURIComponent(location.pathname + location.search)}`} className="font-semibold text-brand-600 hover:underline">
          {t('comments.signIn')}
        </Link>{' '}
        {t('comments.signInWhy')}
      </p>
    )
  }
  if (!user?.email_verified) {
    return <p className="mt-4 rounded-xl bg-page px-4 py-3 text-sm">{t('comments.confirmFirst')}</p>
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!body.trim()) return
    post.mutate(body, { onSuccess: () => setBody('') })
  }

  return (
    <form className="mt-4" onSubmit={submit}>
      <label htmlFor={`comment-${target}`} className="sr-only">
        {t('comments.write')}
      </label>
      <textarea
        id={`comment-${target}`}
        className={box}
        rows={3}
        maxLength={COMMENT_MAX}
        placeholder={t('comments.placeholder')}
        value={body}
        onChange={(e) => {
          setBody(e.target.value)
          post.reset()
        }}
      />
      {post.isError && <Alert tone="error">{errorMessage(post.error, t)}</Alert>}
      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="text-xs text-muted">
          {formatNumber(body.length, lang)} / {formatNumber(COMMENT_MAX, lang)}
        </span>
        <button type="submit" className="btn-primary" disabled={!body.trim() || post.isPending}>
          {t('comments.post')}
        </button>
      </div>
      <p className="mt-2 text-xs text-muted">{t('comments.rules')}</p>
    </form>
  )
}

function CommentItem({ comment, target, id }: { comment: Comment; target: CommentTarget; id: number }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  const { status } = useAuth()
  const location = useLocation()
  const { remove, report } = useCommentActions(target, id)
  const [mode, setMode] = useState<'idle' | 'report' | 'delete'>('idle')
  const [reason, setReason] = useState('')

  const name = comment.author_name ?? t('comments.formerUser')
  const signInPath = `/signin?next=${encodeURIComponent(location.pathname + location.search)}`

  return (
    <li className="flex gap-3 py-4">
      <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand-700">
        {comment.author_name ? [...comment.author_name][0].toUpperCase() : '?'}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="text-sm">
            <span className="font-semibold">{name}</span>{' '}
            <time dateTime={comment.created_at} className="text-xs text-muted">
              {formatDate(comment.created_at, lang)}
            </time>
          </p>
          {mode === 'idle' &&
            (comment.is_mine ? (
              <button type="button" className="rounded-lg border border-line px-2.5 py-1 text-xs text-muted hover:text-coral-600" onClick={() => setMode('delete')}>
                {t('comments.delete')}
              </button>
            ) : comment.reported ? (
              <span className="text-xs text-muted">{t('comments.reported')}</span>
            ) : status === 'signedIn' ? (
              <button type="button" className="rounded-lg border border-line px-2.5 py-1 text-xs text-muted hover:text-ink" onClick={() => setMode('report')}>
                {t('comments.report')}
              </button>
            ) : (
              <Link to={signInPath} className="rounded-lg border border-line px-2.5 py-1 text-xs text-muted hover:text-ink">
                {t('comments.report')}
              </Link>
            ))}
        </div>
        {/* Plain text: React escapes it, so HTML in a comment is shown, never run. */}
        <p className="mt-1 text-sm break-words whitespace-pre-line">{comment.body}</p>

        {mode === 'delete' && (
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            <span>{t('comments.reallyDelete')}</span>
            <button type="button" className="font-semibold text-coral-600 hover:underline" onClick={() => remove.mutate(comment.id)} disabled={remove.isPending}>
              {t('comments.delete')}
            </button>
            <button type="button" className="text-muted hover:underline" onClick={() => setMode('idle')}>
              {t('common.cancel')}
            </button>
          </div>
        )}
        {mode === 'report' && (
          <form
            className="mt-3 space-y-2 rounded-xl bg-page p-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (reason.trim()) report.mutate({ commentId: comment.id, reason }, { onSuccess: () => setMode('idle') })
            }}
          >
            <label htmlFor={`reason-${comment.id}`} className="block text-sm font-semibold">
              {t('comments.reason')}
            </label>
            <textarea
              id={`reason-${comment.id}`}
              className={box}
              rows={2}
              maxLength={REPORT_MAX}
              required
              placeholder={t('comments.reasonHint')}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            {report.isError && <Alert tone="error">{errorMessage(report.error, t)}</Alert>}
            <div className="flex gap-2">
              <button type="submit" className="btn-primary" disabled={!reason.trim() || report.isPending}>
                {t('comments.sendReport')}
              </button>
              <button type="button" className="btn-outline" onClick={() => setMode('idle')}>
                {t('common.cancel')}
              </button>
            </div>
          </form>
        )}
        {(remove.isError || (mode === 'idle' && report.isError)) && <Alert tone="error">{errorMessage(remove.error ?? report.error, t)}</Alert>}
      </div>
    </li>
  )
}
