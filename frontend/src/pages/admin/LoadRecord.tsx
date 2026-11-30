import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Alert } from '@/components/form/Alert'
import { type AdminKind, type AdminRecord, useAdminRecord } from '@/lib/admin'
import { errorMessage } from '@/lib/errors'

import { AdminPage } from './AdminBits'

/**
 * Loads one admin record (or nothing, for a new one) and shows a loading box or
 * an error until it is there. `children` gets the record (null = new).
 */
export function LoadRecord<T extends AdminRecord>({
  kind,
  id,
  children,
}: {
  kind: AdminKind
  id: number | null
  children: (record: T | null) => ReactNode
}) {
  const { t } = useTranslation()
  const record = useAdminRecord<T>(kind, id)

  if (id === null) return <>{children(null)}</>
  if (record.isPending) {
    return (
      <AdminPage>
        <div className="card h-96 animate-pulse" aria-busy="true" />
      </AdminPage>
    )
  }
  if (record.isError) {
    return (
      <AdminPage>
        <Alert tone="error">{errorMessage(record.error, t)}</Alert>
      </AdminPage>
    )
  }
  return <>{children(record.data)}</>
}
