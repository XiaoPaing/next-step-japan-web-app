import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { useAdminSummary } from '@/lib/admin'

import { AdminPage } from './AdminBits'

/** Admin home: the numbers that need attention. The full dashboard comes in step 3.5. */
export function AdminDashboardPage() {
  const { t } = useTranslation()
  const summary = useAdminSummary()

  const cards = [
    { to: '/admin/review', label: t('admin.dashboard.pending'), value: summary.data?.pending_proposals },
    { to: '/admin/schools?status=draft', label: t('admin.dashboard.draftSchools'), value: summary.data?.draft_schools },
    {
      to: '/admin/scholarships?status=draft',
      label: t('admin.dashboard.draftScholarships'),
      value: summary.data?.draft_scholarships,
    },
  ]

  return (
    <AdminPage>
      <h1 className="text-3xl">{t('pages.admin.title')}</h1>
      <p className="mt-2 text-muted">{t('pages.admin.subtitle')}</p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-3">
        {cards.map((card) => (
          <li key={card.to}>
            <Link to={card.to} className="card block p-5 transition-shadow hover:shadow-md">
              <p className="text-sm text-muted">{card.label}</p>
              <p className="mt-2 text-4xl font-extrabold">{card.value ?? '–'}</p>
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link to="/admin/schools/new" className="btn-primary">
          {t('admin.newSchool')}
        </Link>
        <Link to="/admin/scholarships/new" className="btn-outline">
          {t('admin.newScholarship')}
        </Link>
      </div>
    </AdminPage>
  )
}
