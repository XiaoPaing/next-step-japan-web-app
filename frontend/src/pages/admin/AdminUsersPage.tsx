import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useAuth } from '@/auth/useAuth'
import { Alert } from '@/components/form/Alert'
import { type AdminUserRow, useAdminUsers } from '@/lib/admin'
import { api } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { formatDate } from '@/lib/format'

import { AdminPage } from './AdminBits'

const PER_PAGE = 50

/**
 * Admin → Users (HLD "manage users"): find an account, deactivate it (signed out
 * at once, can't sign in), or make someone an admin.
 */
export function AdminUsersPage() {
  const { t } = useTranslation()
  const [typed, setTyped] = useState('')
  const [search, setSearch] = useState('')
  const [role, setRole] = useState('')
  const [page, setPage] = useState(1)

  const query = new URLSearchParams({ page: String(page), per_page: String(PER_PAGE) })
  if (search) query.set('q', search)
  if (role) query.set('role', role)
  const users = useAdminUsers(query.toString())
  const pages = users.data ? Math.max(1, Math.ceil(users.data.total / PER_PAGE)) : 1

  return (
    <AdminPage>
      <h1 className="text-3xl">{t('admin.nav.users')}</h1>
      <p className="mt-2 max-w-3xl text-muted">{t('admin.users.intro')}</p>

      <form
        className="mt-6 flex flex-wrap items-end gap-3"
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          setSearch(typed.trim())
          setPage(1)
        }}
      >
        <div className="min-w-60 flex-1">
          <label htmlFor="user-search" className="mb-1.5 block text-sm font-semibold">
            {t('admin.users.search')}
          </label>
          <input
            id="user-search"
            type="search"
            className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
            placeholder={t('admin.users.searchHint')}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="user-role" className="mb-1.5 block text-sm font-semibold">
            {t('admin.users.role')}
          </label>
          <select
            id="user-role"
            className="rounded-xl border border-line bg-white px-3 py-2.5 text-sm"
            value={role}
            onChange={(e) => {
              setRole(e.target.value)
              setPage(1)
            }}
          >
            <option value="">{t('admin.users.allRoles')}</option>
            <option value="student">{t('role.student')}</option>
            <option value="admin">{t('role.admin')}</option>
          </select>
        </div>
        <button type="submit" className="btn-primary">
          <Search className="size-4" aria-hidden="true" /> {t('admin.users.find')}
        </button>
      </form>

      {users.isError && <Alert tone="error">{errorMessage(users.error, t)}</Alert>}
      <div className="card relative mt-6 overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-line text-xs text-muted uppercase">
            <tr>
              <th className="px-4 py-3">{t('admin.users.name')}</th>
              <th className="px-4 py-3">{t('admin.users.role')}</th>
              <th className="px-4 py-3">{t('admin.users.status')}</th>
              <th className="px-4 py-3">{t('admin.users.joined')}</th>
              <th className="px-4 py-3">
                <span className="sr-only">{t('admin.users.actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {users.data?.items.map((row) => (
              <UserRow key={row.id} row={row} />
            ))}
          </tbody>
        </table>
        {users.data?.items.length === 0 && <p className="p-6 text-muted">{t('admin.users.none')}</p>}
        {users.isPending && <p className="p-6 text-muted">{t('common.loading')}</p>}
      </div>

      {pages > 1 && (
        <div className="mt-4 flex items-center gap-3 text-sm">
          <button type="button" className="btn-outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            {t('common.previous')}
          </button>
          <span>{t('admin.users.page', { page, pages })}</span>
          <button type="button" className="btn-outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            {t('common.next')}
          </button>
        </div>
      )}
    </AdminPage>
  )
}

function UserRow({ row }: { row: AdminUserRow }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  const { user: me } = useAuth()
  const queryClient = useQueryClient()
  const change = useMutation({
    mutationFn: (values: Partial<Pick<AdminUserRow, 'is_active' | 'role'>>) => api.patch(`/admin/users/${row.id}`, values),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] }),
  })
  const isMe = me?.id === row.id

  return (
    <tr className={row.is_active ? '' : 'bg-page text-muted'}>
      <td className="px-4 py-3">
        <p className="font-semibold">
          {row.display_name} {isMe && <span className="text-xs font-normal text-muted">({t('admin.users.you')})</span>}
        </p>
        <p className="text-xs text-muted">
          {row.email}
          {!row.email_verified && ` · ${t('admin.users.unverified')}`}
        </p>
        {change.isError && <p className="mt-1 text-xs text-coral-800">{errorMessage(change.error, t)}</p>}
      </td>
      <td className="px-4 py-3">{t(`role.${row.role}`)}</td>
      <td className="px-4 py-3">{row.is_active ? t('admin.users.active') : t('admin.users.inactive')}</td>
      <td className="px-4 py-3 whitespace-nowrap">{formatDate(row.created_at, lang)}</td>
      <td className="px-4 py-3">
        {!isMe && (
          <div className="flex justify-end gap-2 whitespace-nowrap">
            <button
              type="button"
              className="btn-outline px-3 py-1.5 text-xs"
              disabled={change.isPending}
              onClick={() => change.mutate({ role: row.role === 'admin' ? 'student' : 'admin' })}
            >
              {row.role === 'admin' ? t('admin.users.makeStudent') : t('admin.users.makeAdmin')}
            </button>
            <button
              type="button"
              className={'btn-outline px-3 py-1.5 text-xs ' + (row.is_active ? 'hover:text-coral-800' : '')}
              disabled={change.isPending}
              onClick={() => change.mutate({ is_active: !row.is_active })}
            >
              {row.is_active ? t('admin.users.deactivate') : t('admin.users.reactivate')}
            </button>
          </div>
        )}
      </td>
    </tr>
  )
}
