import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { api } from '@/lib/api'
import type { Health } from '@/lib/types'

function Dot({ ok }: { ok: boolean | null }) {
  const color = ok === null ? 'bg-line' : ok ? 'bg-emerald-500' : 'bg-coral-500'
  return <span className={`inline-block size-2 rounded-full ${color}`} aria-hidden="true" />
}

/**
 * Development only: shows whether the frontend can reach the Flask API and the
 * database. Proves the whole chain (browser -> Vite -> Flask -> Neon) works.
 */
export function ApiStatus() {
  const { t } = useTranslation()
  const health = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => api.get<Health>('/health', signal),
    retry: false,
  })

  const apiOk = health.isPending ? null : health.isSuccess
  const db = health.data?.database
  const dbOk = health.isPending ? null : db === 'ok'

  return (
    <section className="card mt-8 max-w-md p-5 text-sm" aria-live="polite">
      <h2 className="text-xs font-bold uppercase tracking-wider text-muted">
        {t('apiStatus.title')}
      </h2>
      <dl className="mt-3 space-y-2">
        <div className="flex items-center gap-2">
          <Dot ok={apiOk} />
          <dt className="font-semibold">{t('apiStatus.api')}</dt>
          <dd className="text-muted">
            {health.isPending
              ? t('apiStatus.checking')
              : health.isSuccess
                ? `${t('apiStatus.ok')} · v${health.data.version}`
                : t('apiStatus.unreachable')}
          </dd>
        </div>
        {health.isSuccess && db && (
          <div className="flex items-center gap-2">
            <Dot ok={dbOk} />
            <dt className="font-semibold">{t('apiStatus.database')}</dt>
            <dd className="text-muted">{t(`apiStatus.${db}`)}</dd>
          </div>
        )}
      </dl>
    </section>
  )
}
