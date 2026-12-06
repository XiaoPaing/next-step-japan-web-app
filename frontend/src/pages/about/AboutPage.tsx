import { ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/**
 * About NxtStep, and credits for the open data we use (step 3.1).
 *
 * The licenses of the Japanese study data (CC BY, CC BY-SA) require that we name
 * the sources with a link. Keep this list in step with backend/data/japanese/SOURCES.md.
 */

type Source = {
  /** Names stay in English (they are names), so they are marked lang="en". */
  name: string
  url: string
  author: string
  license: string
  licenseUrl: string
  /** i18n key: what NxtStep uses it for */
  usedFor: 'about.used.vocab' | 'about.used.kanji' | 'about.used.kanjiLevels' | 'about.used.code'
}

const SOURCES: Source[] = [
  {
    name: 'JLPT Resources',
    url: 'https://www.tanos.co.uk/jlpt/',
    author: 'Jonathan Waller',
    license: 'CC BY',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    usedFor: 'about.used.vocab',
  },
  {
    name: 'KANJIDIC',
    url: 'https://www.edrdg.org/wiki/index.php/KANJIDIC_Project',
    author: 'Electronic Dictionary Research and Development Group',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://www.edrdg.org/edrdg/licence.html',
    usedFor: 'about.used.kanji',
  },
  {
    name: 'open-anki-jlpt-decks',
    url: 'https://github.com/jamsinclair/open-anki-jlpt-decks',
    author: 'Jamie Sinclair',
    license: 'MIT',
    licenseUrl: 'https://github.com/jamsinclair/open-anki-jlpt-decks/blob/main/LICENSE',
    usedFor: 'about.used.code',
  },
  {
    name: 'kanji-data',
    url: 'https://github.com/davidluzgouveia/kanji-data',
    author: 'David Gouveia',
    license: 'MIT',
    licenseUrl: 'https://github.com/davidluzgouveia/kanji-data/blob/master/LICENSE',
    usedFor: 'about.used.kanjiLevels',
  },
]

function OutLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline">
      {children}
      <ExternalLink className="size-3.5" aria-hidden="true" />
    </a>
  )
}

export function AboutPage() {
  const { t } = useTranslation()

  return (
    <div className="container-page max-w-3xl py-12">
      <h1 className="text-3xl">{t('about.title')}</h1>
      <p className="mt-4 leading-relaxed">{t('about.intro')}</p>

      <section className="mt-10" aria-labelledby="about-schools">
        <h2 id="about-schools" className="text-xl">{t('about.schoolsTitle')}</h2>
        <p className="mt-3 leading-relaxed text-muted">{t('about.schoolsText')}</p>
      </section>

      <section className="mt-10" aria-labelledby="about-study">
        <h2 id="about-study" className="text-xl">{t('about.studyTitle')}</h2>
        <p className="mt-3 leading-relaxed text-muted">{t('about.studyText')}</p>

        <ul className="mt-6 space-y-4">
          {SOURCES.map((source) => (
            <li key={source.name} className="card p-5">
              <p className="text-lg">
                <OutLink href={source.url}>
                  <span lang="en">{source.name}</span>
                </OutLink>
              </p>
              <dl className="mt-2 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[8rem_1fr]">
                <dt className="text-muted">{t('about.by')}</dt>
                <dd lang="en">{source.author}</dd>
                <dt className="text-muted">{t('about.usedFor')}</dt>
                <dd>{t(source.usedFor)}</dd>
                <dt className="text-muted">{t('about.license')}</dt>
                <dd>
                  <OutLink href={source.licenseUrl}>
                    <span lang="en">{source.license}</span>
                  </OutLink>
                </dd>
              </dl>
            </li>
          ))}
          <li className="card p-5">
            <p className="text-lg font-semibold">{t('about.teamTitle')}</p>
            <p className="mt-2 text-sm">{t('about.used.team')}</p>
          </li>
        </ul>

        <p className="mt-6 text-sm leading-relaxed text-muted">{t('about.shareAlike')}</p>
      </section>

      <section className="mt-10" aria-labelledby="about-news">
        <h2 id="about-news" className="text-xl">{t('about.newsTitle')}</h2>
        <p className="mt-3 leading-relaxed text-muted">{t('about.news')}</p>
        <p className="mt-3 text-sm">
          <a lang="ja" href="https://www.mext.go.jp/b_menu/1351168.htm" target="_blank" rel="noreferrer" className="font-semibold text-brand-600 hover:underline">
            文部科学省ウェブサイト利用規約
          </a>
        </p>
      </section>
    </div>
  )
}
