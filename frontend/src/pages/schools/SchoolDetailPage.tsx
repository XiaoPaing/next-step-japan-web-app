import { ChevronRight, ExternalLink } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams, useSearchParams } from 'react-router'

import { SchoolMark } from '@/components/SchoolMark'
import { Comments } from '@/components/Comments'
import { CompareTray } from '@/components/CompareTray'
import { CompareButton } from '@/components/CompareButton'
import { FavoriteButton } from '@/components/FavoriteButton'
import { Alert } from '@/components/form/Alert'
import { LocalizedText } from '@/components/LocalizedText'
import type { Language } from '@/i18n'
import { ApiError } from '@/lib/api'
import { type SchoolDetail, useMajor, useMeta, useSchool } from '@/lib/catalog'
import { errorMessage } from '@/lib/errors'
import { formatDate, pickText } from '@/lib/format'
import { commonsPage, prefectureName } from '@/lib/schoolDisplay'

import { MajorPanel } from './MajorPanel'
import { AboutDataCard, NextOpenCampusCard, ScholarshipsHereCard } from './SchoolSideCards'

/** The school page (design p.7): /schools/minato-intl?major=12 */
export function SchoolDetailPage() {
  const { t } = useTranslation()
  const { schoolId = '' } = useParams()
  const school = useSchool(schoolId)

  if (school.isPending) {
    return (
      <div className="container-page py-10" aria-busy="true">
        <div className="card h-72 animate-pulse" />
      </div>
    )
  }
  if (school.isError) {
    const notFound = school.error instanceof ApiError && school.error.status === 404
    return (
      <div className="container-page py-16 text-center">
        {notFound ? (
          <>
            <h1 className="text-2xl">{t('schoolDetail.notFound')}</h1>
            <p className="mt-2 text-muted">{t('schoolDetail.notFoundText')}</p>
          </>
        ) : (
          <div className="mx-auto max-w-md">
            <Alert tone="error">{errorMessage(school.error, t)}</Alert>
          </div>
        )}
        <Link to="/schools" className="btn-primary mt-8">
          {t('schoolDetail.backToSearch')}
        </Link>
      </div>
    )
  }
  return <SchoolView school={school.data} />
}

function SchoolView({ school }: { school: SchoolDetail }) {
  const { t, i18n } = useTranslation()
  const lang: Language = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  const meta = useMeta()
  const [params, setParams] = useSearchParams()

  // The chosen major is in the URL (?major=12); otherwise the first one.
  const fromUrl = Number(params.get('major'))
  const selected = school.majors.find((m) => m.id === fromUrl) ?? school.majors[0] ?? null
  const major = useMajor(selected?.id ?? null)

  const name = pickText(school.name_ja, school.name_en, lang).text
  useEffect(() => {
    document.title = `${name} | NxtStep`
    return () => {
      document.title = 'NxtStep'
    }
  }, [name])

  const prefecture = prefectureName(school.prefecture, meta.data, lang)
  const city = pickText(school.city_ja, school.city_en, lang).text
  const description = pickText(school.description_ja, school.description_en, lang).text
  const nextEvent = school.upcoming_events[0]

  return (
    <div className="container-page py-6 sm:py-8">
      <nav aria-label={t('schoolDetail.breadcrumb')} className="text-sm">
        <ol className="flex flex-wrap items-center gap-1.5 text-muted">
          <li>
            <Link to="/schools" className="font-medium text-brand-600 hover:underline">
              {t('nav.schools')}
            </Link>
          </li>
          <ChevronRight className="size-3.5" aria-hidden="true" />
          <li>
            <Link to={`/schools?prefecture=${school.prefecture}`} className="hover:underline">
              {prefecture}
            </Link>
          </li>
          <ChevronRight className="size-3.5" aria-hidden="true" />
          <li aria-current="page" className="font-medium text-ink">
            {name}
          </li>
        </ol>
      </nav>

      {/* ---------- Header card ---------- */}
      <header className="card relative mt-4 overflow-hidden">
        {school.photo_url && <SchoolPhoto school={school} />}
        <div className="relative p-5 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="chip rounded-full bg-navy-900 px-3 py-1 text-white">
                {t(`schoolType.${school.type}`)}
              </span>
              <span className="text-muted">
                {[city, prefecture].filter(Boolean).join(', ')} / {t(`ownership.${school.ownership}`)}
              </span>
              {school.has_english_program && (
                <span className="chip rounded-full bg-coral-100 px-3 py-1 text-ink">
                  {t('schools.englishProgram')}
                </span>
              )}
              {school.has_dormitory && (
                <span className="chip rounded-full bg-brand-50 px-3 py-1 text-brand-700">
                  {t('schoolDetail.dormitory')}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {school.website && (
                <a href={school.website} target="_blank" rel="noreferrer" className="btn-outline">
                  {t('schoolDetail.officialSite')} <ExternalLink className="size-4" aria-hidden="true" />
                </a>
              )}
              <CompareButton type="school" id={school.id} name={name} />
              <FavoriteButton type="school" id={school.id} name={name} />
            </div>
          </div>

          <div className="mt-5 flex items-center gap-4">
            <SchoolMark
              type={school.type}
              emblemUrl={school.emblem_url}
              className="size-14 text-2xl shadow-sm sm:size-16"
            />
            <h1 className="text-2xl leading-tight sm:text-4xl">
              <span lang="ja">{school.name_ja}</span>
              {school.name_en && (
                <>
                  <span className="mx-2 font-light text-line sm:mx-3" aria-hidden="true">
                    |
                  </span>
                  {/* Both names on purpose (design p.7); lang="en" so screen readers say it in English */}
                  <span lang="en" className="text-brand-600">
                    {school.name_en}
                  </span>
                </>
              )}
            </h1>
          </div>

          {description && <p className="mt-4 max-w-3xl text-muted sm:text-lg">{description}</p>}

          {school.campuses.length > 0 && (
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <h2 className="mr-1 text-sm font-bold">{t('schoolDetail.campuses')}</h2>
              <ul className="flex flex-wrap gap-2">
                {school.campuses.map((c) => (
                  <li key={c.id} className="rounded-full border border-line bg-white px-3 py-1 text-sm">
                    <LocalizedText ja={c.name_ja} en={c.name_en} />
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-5">
            <h2 className="text-sm font-bold">
              {t('schoolDetail.majors')}{' '}
              <span className="font-normal text-muted">
                · {school.majors.length} · {t('schoolDetail.clickMajor')}
              </span>
            </h2>
            {school.majors.length === 0 ? (
              <p className="mt-2 text-sm text-muted">{t('schoolDetail.noMajors')}</p>
            ) : (
              <ul className="mt-2 flex flex-wrap gap-2">
                {school.majors.map((m) => {
                  const active = m.id === selected?.id
                  return (
                    <li key={m.id}>
                      <button
                        type="button"
                        aria-pressed={active}
                        onClick={() => setParams({ major: String(m.id) }, { replace: true })}
                        className={
                          'inline-flex items-center gap-1 rounded-full border px-4 py-2 text-sm font-medium transition-colors ' +
                          (active
                            ? 'border-coral-700 bg-coral-700 text-white'
                            : 'border-line bg-white hover:border-coral-500')
                        }
                      >
                        <LocalizedText ja={m.name_ja} en={m.name_en} />
                        <ChevronRight className="size-4" aria-hidden="true" />
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          {school.last_verified_at && (
            <p className="mt-5 text-xs text-muted">
              {t('common.lastChecked')}: {formatDate(school.last_verified_at, lang)}
              {school.source_url && ` · ${t('schoolDetail.sourceOfficial')}`}
            </p>
          )}
        </div>
      </header>

      {/* ---------- Major + side cards ---------- */}
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <CompareTray type="major" />
          {major.data ? (
            <MajorPanel major={major.data} loading={major.isPlaceholderData || major.isFetching} />
          ) : major.isError ? (
            <Alert tone="error">{errorMessage(major.error, t)}</Alert>
          ) : selected ? (
            <div className="card h-80 animate-pulse" aria-busy="true" />
          ) : null}

          <Comments
            tabs={[
              { target: 'school', id: school.id, label: t('comments.thisSchool') },
              ...(major.data
                ? [{ target: 'major' as const, id: major.data.id, label: pickText(major.data.name_ja, major.data.name_en, lang).text }]
                : []),
            ]}
          />
        </div>

        <aside className="space-y-6">
          {nextEvent && <NextOpenCampusCard event={nextEvent} school={school} />}
          {school.scholarships.length > 0 && (
            <ScholarshipsHereCard scholarships={school.scholarships} schoolId={school.id} />
          )}
          <AboutDataCard school={school} />
        </aside>
      </div>
    </div>
  )
}

/**
 * Campus photo from the school's official website, shown as a banner with a credit.
 * The image stays on the school's site (we only link to it). If it no longer loads,
 * the banner hides itself.
 */
function SchoolPhoto({ school }: { school: SchoolDetail }) {
  const { t, i18n } = useTranslation()
  const [failed, setFailed] = useState(false)
  if (failed || !school.photo_url) return null
  const lang: Language = i18n.resolvedLanguage === 'ja' ? 'ja' : 'en'
  const name = pickText(school.name_ja, school.name_en, lang).text
  // A free photo (Wikimedia Commons) names its photographer and licence and links to
  // the photo's page there; the school's own photo links to the school's website.
  const credit = school.photo_credit
    ? t('schoolDetail.photoBy', { credit: school.photo_credit })
    : t('schoolDetail.photoCredit', { name })
  const creditLink = school.photo_credit ? commonsPage(school.photo_url) ?? school.website : school.website
  return (
    <figure className="relative h-44 bg-line sm:h-64">
      <img
        src={school.photo_url}
        alt={t('schoolDetail.photoAlt', { name })}
        referrerPolicy="no-referrer"
        className="size-full object-cover"
        onError={() => setFailed(true)}
      />
      <figcaption className="absolute right-2 bottom-2 rounded bg-black/60 px-2 py-0.5 text-xs text-white">
        {creditLink ? (
          <a href={creditLink} target="_blank" rel="noreferrer" className="hover:underline">
            {credit}
          </a>
        ) : (
          credit
        )}
      </figcaption>
    </figure>
  )
}
