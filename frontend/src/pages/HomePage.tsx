import { useTranslation } from 'react-i18next'

import { ApiStatus } from '@/components/ApiStatus'

/** Landing page. The full design (search, feature cards, calendar...) comes in step 1.11. */
export function HomePage() {
  const { t } = useTranslation()

  return (
    <div className="container-page py-12 sm:py-20">
      <p className="inline-flex items-center gap-2 rounded-full bg-coral-100 px-3 py-1 text-xs font-semibold text-ink">
        <span className="size-1.5 rounded-full bg-coral-500" aria-hidden="true" />
        {t('home.badge')}
      </p>
      <h1 className="mt-5 max-w-2xl text-4xl leading-tight sm:text-5xl lg:text-6xl">
        {t('home.titleStart')}{' '}
        <span className="underline decoration-coral-500 decoration-4 underline-offset-8">
          {t('home.titleHighlight')}
        </span>
      </h1>
      <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">{t('home.subtitle')}</p>
      <p className="mt-6 text-sm text-muted">{t('placeholder.comingInStep', { step: '1.11' })}</p>

      {import.meta.env.DEV && <ApiStatus />}
    </div>
  )
}
