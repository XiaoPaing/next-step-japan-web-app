import { Construction } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

interface PlaceholderPageProps {
  /** Key under "pages" in en.json / ja.json, e.g. "schools". */
  page: string
  /** Plan step that builds the real page, e.g. "1.4". */
  step: string
  children?: ReactNode
}

/** Temporary page with the right title, until the real page is built. */
export function PlaceholderPage({ page, step, children }: PlaceholderPageProps) {
  const { t } = useTranslation()

  return (
    <div className="container-page py-10 sm:py-14">
      <h1 className="text-3xl sm:text-4xl">{t(`pages.${page}.title`)}</h1>
      <p className="mt-2 max-w-2xl text-muted">{t(`pages.${page}.subtitle`)}</p>
      <div className="card mt-8 flex items-center gap-3 p-6 text-sm text-muted">
        <Construction className="size-5 shrink-0 text-coral-500" aria-hidden="true" />
        {t('placeholder.comingInStep', { step })}
      </div>
      {children}
    </div>
  )
}
