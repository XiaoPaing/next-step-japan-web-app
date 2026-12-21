/**
 * Japanese check (step 1.7): every page, shown in Japanese with Japanese data,
 * must not contain English words, in the text or in screen-reader labels.
 *
 * If this fails after you add a page or a text, put the text in ja.json (or, for
 * a word that is really English on purpose, wrap it in an element with lang="en").
 */
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from 'i18next'
import { beforeEach, describe, expect, it } from 'vitest'

import type { MajorDetail, Meta, SchoolDetail } from '@/lib/catalog'
import type { ScholarshipDetail } from '@/lib/scholarships'
import { makeUser, signedInAs } from '@/test/mockApi'
import { renderApp } from '@/test/render'

/** Words that are fine on a Japanese page. */
const ALLOWED = new Set([
  'NxtStep', 'Nxt', 'Step', 'JLPT', 'EJU', 'IT', 'EN', 'JASSO', 'Google', 'API', 'OK', 'ADMIN', 'CSV', 'csv', 'Excel', 'Shift', 'JIS', 'UTF', 'MB', 'Apple', 'Outlook', 'ics',
  'KANJIDIC', 'CC', 'BY', 'SA', 'MEXT', 'Gemini', 'AI', 'Yahoo', 'GitHub', 'Actions', // names of licenses, data and services
  'IP', 'HTTPS', 'CSRF', 'Argon', 'English', // written in English letters in Japanese too (privacy page)
])

/** All English words on the page (outside lang="en" parts), except allowed ones. */
function englishWords(root: HTMLElement = document.body): string[] {
  const found = new Set<string>()
  const collect = (text: string | null) => {
    const cleaned = (text ?? '')
      .replace(/https?:\/\/\S*/g, ' ') // links (also an empty "https://" hint)
      .replace(/\S+@\S+/g, ' ') // email addresses
      .replace(/\bv\d[\d.]*/g, ' ') // version numbers like v0.1.0
      .replace(/\b[a-z0-9]+(?:-[a-z0-9]+)+\b/g, ' ') // codes like minato-intl (not English text)
    for (const [word] of cleaned.matchAll(/[A-Za-z][A-Za-z’']+/g)) {
      if (!ALLOWED.has(word)) found.add(word)
    }
  }
  // Skipped: parts marked English, and the inside of form boxes (that's data being edited).
  const skip = (el: Element | null) =>
    Boolean(el?.closest('[lang="en"], script, style, svg, textarea, option'))

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    if (!skip(walker.currentNode.parentElement)) collect(walker.currentNode.textContent)
  }
  for (const el of root.querySelectorAll('[aria-label], [placeholder], [title], [alt]')) {
    if (skip(el)) continue
    for (const attr of ['aria-label', 'placeholder', 'title', 'alt']) collect(el.getAttribute(attr))
  }
  return [...found].sort()
}

// ---------- Japanese sample data ----------

const META: Meta = {
  prefectures: [{ code: 'tokyo', name_en: 'Tokyo', name_ja: '東京都', region: 'kanto' }],
  regions: ['kanto'],
  fields: ['it', 'business', 'design', 'japanese', 'engineering'],
  school_types: ['university', 'junior_college', 'vocational', 'college'],
  ownerships: ['private'],
  exam_types: ['eju'],
  provider_types: ['government'],
}

const campus = { id: 1, name_ja: '芝浦キャンパス', name_en: 'Shibaura', prefecture: 'tokyo', city_ja: '港区', city_en: 'Minato' }
const major = {
  id: 10, code: 'cs', faculty_ja: '情報科学部', faculty_en: 'Faculty of Informatics', name_ja: '情報科学科',
  name_en: 'Computer Science', field: 'it', degree: 'bachelor', duration_years: 4, capacity: 1200,
  intl_quota: 20, intl_quota_few: false, intl_quota_whole_faculty: false, capacity_whole_faculty: false, tuition_yearly: 1_380_000, entrance_fee: 250_000, campus, last_verified_at: null, source_url: null,
}
const SCHOOL: SchoolDetail = {
  id: 1, slug: 'minato-intl', type: 'university', name_ja: '港国際大学', name_en: 'Minato International University',
  ownership: 'private', prefecture: 'tokyo', city_ja: '港区', city_en: 'Minato', has_english_program: true,
  has_dormitory: true, emblem_url: null, majors_count: 1, tuition_min: 1_380_000, next_deadline: '2099-01-09',
  next_open_campus: new Date(Date.now() + 5 * 86_400_000).toISOString(), jlpt_easiest: 'N2', eju_required: true,
  last_verified_at: '2026-11-30T00:00:00Z', source_url: 'https://example.com/a', website: 'https://example.com',
  intl_student_page: 'https://example.com/intl', description_ja: '東京都心の大学です。', description_en: 'A university.',
  photo_url: null, photo_credit: null, campuses: [campus], majors: [major],
  upcoming_events: [{
    id: 5, title_ja: '留学生向けオープンキャンパス', title_en: 'Open Campus', start_at: '2099-12-12T01:00:00Z',
    end_at: '2099-12-12T06:00:00Z', place_ja: '芝浦キャンパス', place_en: 'Shibaura', is_online: false,
    for_international: true, reservation_url: 'https://example.com/oc', last_verified_at: null, source_url: null,
  }],
  scholarships: [{
    id: 3, slug: 'reduction', name_ja: '授業料減免', name_en: 'Tuition Reduction', provider_type: 'school',
    amount_type: 'tuition_reduction', amount: null, reduction_rate: 30, period_ja: '1年間', period_en: '1 year',
    application_end: null,
  }],
}
const MAJOR: MajorDetail = {
  ...major, eju_required: false, description_ja: null, description_en: null,
  school: { id: 1, slug: 'minato-intl', type: 'university', name_ja: '港国際大学', name_en: 'Minato', prefecture: 'tokyo' },
  admissions: [{
    id: 100, year: 2027, name_ja: '私費外国人留学生入試', name_en: 'International admission',
    exam_types: ['eju', 'own_exam', 'interview', 'essay', 'documents'], eju_required: true,
    eju_subjects: ['japanese', 'science', 'japan_and_world', 'math1', 'math2'], jlpt_min_level: 'N2',
    application_start: '2099-01-01', application_end: '2099-01-09', exam_date: '2099-01-29',
    result_date: '2099-02-13', last_verified_at: null, source_url: null,
  }],
}
const SCHOLARSHIP: ScholarshipDetail = {
  id: 1, slug: 'sakura', name_ja: 'さくら奨学金', name_en: 'Sakura Scholarship', provider_type: 'private_foundation',
  provider_ja: 'さくら財団', provider_en: 'Sakura Foundation', amount_type: 'monthly', amount: 50_000,
  reduction_rate: null, period_ja: '2年間', period_en: '2 years', language_school_ok: true, apply_before_entry: true,
  can_combine: false, jlpt_min_level: 'N2', tags_en: ['Interview'], tags_ja: ['面接あり'],
  application_start: '2099-01-01', application_end: '2099-12-21', last_verified_at: '2026-11-30T00:00:00Z',
  source_url: 'https://example.com/s', description_ja: '留学生のための奨学金です。', description_en: 'A scholarship.',
  url: 'https://example.com/s', schools: [{ id: 1, slug: 'minato-intl', type: 'university', name_ja: '港国際大学', name_en: 'Minato', prefecture: 'tokyo' }],
}

const page = <T,>(items: T[]) => [200, { items, total: 45, page: 1, per_page: 20 }] as [number, unknown]

const API: Record<string, [number, unknown]> = {
  'GET /meta': [200, META],
  'GET /schools': page([SCHOOL]),
  'GET /schools/minato-intl': [200, SCHOOL],
  'GET /schools/1': [200, SCHOOL],
  'GET /majors/10': [200, MAJOR],
  'GET /scholarships': page([SCHOLARSHIP]),
  'GET /scholarships/sakura': [200, SCHOLARSHIP],
  'GET /schools/1/comments': [200, { items: [
    { id: 1, body: '駅から近いです。', created_at: '2026-12-01T03:00:00Z', author_name: 'まい', is_mine: false, reported: false },
    { id: 2, body: '先生が親切です。', created_at: '2026-12-01T03:00:00Z', author_name: null, is_mine: false, reported: true },
    { id: 3, body: '私のコメント', created_at: '2026-12-01T03:00:00Z', author_name: 'さくら', is_mine: true, reported: false },
  ], total: 30, page: 1, per_page: 10 }],
  'GET /majors/10/comments': [200, { items: [], total: 0, page: 1, per_page: 10 }],
  'GET /jp/summary': [200, [{ level: 'N2', counts: { vocab: 1, kanji: 1, grammar: 1, reading: 1 } }]],
  'GET /jp/items?level=N2&category=kanji&page=1&per_page=12': [200, { items: [{
    id: 1, level: 'N2', category: 'kanji', title: '募', source: 'KANJIDIC',
    content: { kanji: '募', meanings: ['recruit'], on: ['ぼ'], kun: ['つの(る)'], strokes: 12 },
  }], total: 1, page: 1, per_page: 12 }],
  'GET /jp/items?level=N2&category=reading&page=1&per_page=12': [200, { items: [{
    id: 2, level: 'N2', category: 'reading', title: '奨学金', source: 'team',
    content: { title_en: 'Scholarships', text_ja: '本文です。', words: [{ word: '奨学金', reading: 'しょうがくきん', meaning_en: 'scholarship' }],
               questions: [{ question_ja: '問題', choices: ['あ', 'い'], answer: 0 }] },
  }], total: 1, page: 1, per_page: 12 }],
  'GET /jp/hot-topics': [200, [{ id: 1, topic_date: '2026-12-06', position: 1, title_ja: '説明会', summary_ja: '要約です。',
    source_url: 'https://example.com', source_name: '文部科学省 (MEXT)', vocab: [{ id: 5, word: '締め切り', reading: 'しめきり', meaning_en: 'deadline', jlpt_level: 'N2' }] }]],
}

// ---------- The check, page by page ----------

beforeEach(async () => {
  await i18n.changeLanguage('ja')
})

describe('every page in Japanese has no English left', () => {
  it.each([
    ['/', 'NxtStep'],
    ['/schools', '港国際大学'],
    ['/schools/minato-intl', '数学コース1'],
    ['/scholarships?school=1', 'さくら奨学金'],
    ['/scholarships/sakura', '留学生のための奨学金です。'],
    ['/signin', 'パスワードを忘れた方'],
    ['/signup', 'アカウントを作成'],
    ['/forgot-password', '再設定リンクを送る'],
    ['/reset-password?token=x', '新しいパスワードを設定'],
    ['/verify-email', 'リンクが正しくありません'],
    ['/does-not-exist', 'ページが見つかりません'],
    ['/unsubscribe?token=x', 'すべてのメールを止める'],
    ['/about', '日本語学習の内容とクレジット'],
    ['/privacy', '集める情報'],
    ['/japanese?category=kanji', '音読み'],
    ['/japanese?category=reading', '本文を読む'],
  ])('%s', async (path, waitForText) => {
    await renderApp(path, { api: API })
    // Wait until the page's data is shown, then look for English.
    await screen.findAllByText(new RegExp(waitForText))

    expect(englishWords()).toEqual([])
  })

  it('signed-in pages (header menu, My page, unconfirmed-email bar)', async () => {
    await renderApp('/me', { api: { ...API, ...signedInAs(makeUser({ display_name: 'さくら', preferred_lang: 'ja', email_verified: false })) } })
    await screen.findByText(/メールアドレスを確認してください/)
    screen.getByRole('button', { name: /マイページ/ }).click()
    await screen.findByRole('menuitem', { name: 'ログアウト' })

    expect(englishWords()).toEqual([])
  })

  it('My page → saved words, list and flashcards', async () => {
    const words = [
      { id: 1, word: '挑戦', reading: 'ちょうせん', meaning_en: 'challenge', jlpt_level: 'N2', source: 'study', from_topic_title: null, from_date: null, jp_item_id: 1, saved_at: '' },
      { id: 2, word: '締め切り', reading: 'しめきり', meaning_en: 'deadline', jlpt_level: 'N2', source: 'hot_topic', from_topic_title: '説明会', from_date: '2026-12-06', jp_item_id: null, saved_at: '' },
    ]
    await renderApp('/me/words', {
      api: { ...API, ...signedInAs(makeUser({ display_name: 'さくら', preferred_lang: 'ja' })), 'GET /me/saved-words': [200, words] },
    })
    await screen.findByText('学習リストから')
    expect(englishWords()).toEqual([])

    await userEvent.setup().click(screen.getByRole('button', { name: '単語カード' }))
    await screen.findByText('2枚中 1枚目')
    expect(englishWords()).toEqual([])
  })

  it('My page with favorites of every type', async () => {
    const ref = { id: 1, slug: 'minato-intl', type: 'university', name_ja: '港国際大学', name_en: 'Minato', prefecture: 'tokyo' }
    const favorites = [
      { id: 1, target_type: 'school', target_id: 1, created_at: '', item: { name_ja: '港国際大学', name_en: 'Minato', school: ref, city_ja: '港区', city_en: 'Minato', next_open_campus: '2099-12-12T01:00:00Z', next_deadline: null } },
      { id: 2, target_type: 'major', target_id: 10, created_at: '', item: { name_ja: '情報科学科', name_en: 'CS', school: ref, next_deadline: '2099-01-09' } },
      { id: 3, target_type: 'scholarship', target_id: 1, created_at: '', item: { name_ja: 'さくら奨学金', name_en: 'Sakura', slug: 'sakura', provider_ja: 'さくら財団', provider_en: 'Sakura', provider_type: 'private_foundation', amount_type: 'monthly', amount: 50_000, reduction_rate: null, next_deadline: '2099-12-21' } },
      { id: 4, target_type: 'event', target_id: 5, created_at: '', item: { name_ja: '説明会', name_en: 'Info session', school: ref, start_at: '2099-12-19T01:00:00Z', end_at: null, is_online: true } },
      { id: 5, target_type: 'event', target_id: 6, created_at: '', item: null },
    ]
    await renderApp('/me', {
      api: {
        ...API,
        ...signedInAs(makeUser({ display_name: 'さくら', preferred_lang: 'ja', jlpt_level: 'N2' })),
        'GET /favorites': [200, favorites],
        'GET /favorites/ids': [200, favorites.map(({ id, target_type, target_id }) => ({ id, target_type, target_id }))],
      },
    })
    await screen.findByText('現在は公開されていません')
    await screen.findByText(/東京都/)

    expect(englishWords()).toEqual([])
  })

  it.each([
    ['/me/reminders', '出願締め切り'],
    ['/me/account', 'アカウントの削除'],
  ])('My page settings %s', async (path, waitForText) => {
    await renderApp(path, {
      api: {
        ...API,
        ...signedInAs(makeUser({ display_name: 'さくら', preferred_lang: 'ja', email_verified: false })),
        'GET /favorites': [200, []],
        'GET /me/notifications': [200, { email_enabled: true, remind_open_campus_days: [7, 1], remind_deadline_days: [7, 1], notify_data_change: true }],
      },
    })
    await screen.findAllByText(waitForText)

    expect(englishWords()).toEqual([])
  })

  it('compare page (majors, with differences and "No data")', async () => {
    const ref = { id: 1, slug: 'minato-intl', type: 'university', name_ja: '港国際大学', name_en: 'Minato', prefecture: 'tokyo', city_ja: '港区', city_en: 'Minato', ownership: 'private' }
    const item = (id: number, extra: object) => ({
      id, name_ja: '情報科学科', name_en: 'CS', school: ref, tuition: 1_000_000, entrance_fee: null, capacity: 100, intl_quota: null,
      exam_types: ['eju', 'interview'], jlpt_easiest: 'N2', eju: 'required', next_deadline: '2099-01-09',
      next_open_campus: { start_at: '2099-12-12T01:00:00Z', is_online: true }, last_verified_at: '2026-11-30T00:00:00Z', ...extra,
    })
    await renderApp('/compare?type=major', {
      api: {
        ...API,
        ...signedInAs(makeUser({ display_name: 'さくら', preferred_lang: 'ja' })),
        'GET /compare/lists': [200, { school: [], major: [1, 2] }],
        'GET /compare': [200, { type: 'major', items: [item(1, {}), item(2, { eju: 'some', next_open_campus: null, tuition: 900_000 })], missing: [3] }],
      },
    })
    await screen.findAllByText('違いあり')

    expect(englishWords()).toEqual([])
  })

  it.each(['', '&view=list'])('open campus calendar %s (with an event, a deadline and my link)', async (view) => {
    const ref = { id: 1, slug: 'minato-intl', type: 'university', name_ja: '港国際大学', name_en: 'Minato', prefecture: 'tokyo', website: null }
    await renderApp(`/open-campus?month=2099-01&day=2099-01-15${view}`, {
      api: {
        ...API,
        ...signedInAs(makeUser({ display_name: 'さくら', preferred_lang: 'ja' })),
        'GET /me/calendar-feed': [200, { token: 'abc' }],
        'GET /events': [200, {
          events: [{ id: 5, title_ja: 'オープンキャンパス', title_en: 'Open Campus', start_at: '2099-01-15T01:00:00Z', end_at: null, place_ja: null, place_en: 'Shibaura', is_online: true, for_international: true, reservation_url: null, last_verified_at: null, source_url: null, school: ref, campus: null }],
          deadlines: [{ id: 9, date: '2099-01-15', name_ja: null, name_en: 'International route', major: { id: 12, name_ja: '情報科学科', name_en: 'CS' }, school: ref, source_url: null }],
        }],
      },
    })
    await screen.findAllByText('オープンキャンパス')
    await screen.findByDisplayValue(/calendar\/abc\.ics/)

    expect(englishWords()).toEqual([])
  })

  it('admin area', async () => {
    const old = new Date(Date.now() - 50 * 3600_000).toISOString()
    await renderApp('/admin', {
      api: {
        ...API,
        ...signedInAs(makeUser({ display_name: 'さくら', role: 'admin', preferred_lang: 'ja' })),
        'GET /admin/summary': [200, { pending_proposals: 1, draft_schools: 0, draft_scholarships: 0, draft_hot_topics: 1, open_reports: 1 }],
        'GET /admin/stats': [200, {
          users: { total: 1200, active: 1190, admins: 2, verified: 1000, new_7d: 5 },
          activity: { favorites: 3, saved_words: 4, comments: 5, comments_7d: 1, open_reports: 1 },
          catalog: { schools: 1, majors: 2, scholarships: 3, upcoming_events: 4 },
          stale: { total: 60, by_kind: { schools: 1, majors: 59, admissions: 0, events: 0, scholarships: 0 }, items: [
            { kind: 'majors', id: 1, name: '港国際大学 / 情報科学科', last_verified_at: null, edit_path: '/admin/majors/1' },
            { kind: 'schools', id: 1, name: '港国際大学', last_verified_at: '2026-08-01T00:00:00Z', edit_path: '/admin/schools/1' },
          ] },
          jobs: [
            { job: 'daily_reminders', last_run_at: null, last_ok: null, last_message: null, failures_7d: 0 },
            { job: 'hot_topics', last_run_at: old, last_ok: false, last_message: 'Gemini answered HTTP 503', failures_7d: 2 },
            { job: 'publish_hot_topics', last_run_at: old, last_ok: true, last_message: 'Published 3 topics.', failures_7d: 0 },
          ],
          recent_failures: [{ job: 'hot_topics', message: 'Gemini answered HTTP 503', ran_at: old }],
        }],
        'GET /admin/imports': [200, [{ id: 1, target_table: 'majors', filename: '学科.csv', status: 'failed', rows_total: 3, rows_ok: 2, rows_failed: 1, started_at: '2026-11-30T00:00:00Z', finished_at: null, started_by_name: 'さくら', error_log: [] }]],
      },
    })
    await screen.findByText('定期ジョブ')
    await screen.findByText(/成功2行/)

    expect(englishWords()).toEqual([])
  })

  it('admin: CSV import (with a result and row errors)', async () => {
    await renderApp('/admin/import', {
      api: {
        ...API,
        ...signedInAs(makeUser({ display_name: 'さくら', role: 'admin', preferred_lang: 'ja' })),
        'GET /admin/summary': [200, { pending_proposals: 0, draft_schools: 0, draft_scholarships: 0 }],
        'GET /admin/imports/columns': [200, { schools: [{ name: 'slug', required: true }], campuses: [], majors: [], admissions: [], scholarships: [], open_campus_events: [] }],
        'GET /admin/imports': [200, [{ id: 1, target_table: 'majors', filename: '学科.csv', status: 'succeeded', rows_total: 3, rows_ok: 2, rows_failed: 1, started_at: '2026-11-30T00:00:00Z', finished_at: null, started_by_name: 'さくら', error_log: [] }]],
        'POST /admin/imports': [200, { dry_run: true, job_id: null, rows_total: 3, created: 1, updated: 0, proposed: 1, unchanged: 0, failed: 1, errors: [{ row: 3, column: 'prefecture', message: 'Must be one of: aichi, akita.' }] }],
      },
    })
    await userEvent.setup().upload(await screen.findByLabelText(/CSVファイル/), new File(['slug\n'], 'a.csv'))
    screen.getByRole('button', { name: 'ファイルを確認' }).click()
    await screen.findByText(/3行を確認しました/)

    expect(englishWords()).toEqual([])
  })

  it('admin: hot topics (a draft, AI off)', async () => {
    await renderApp('/admin/hot-topics', {
      api: {
        ...API,
        ...signedInAs(makeUser({ display_name: 'さくら', role: 'admin', preferred_lang: 'ja' })),
        'GET /admin/summary': [200, { pending_proposals: 0, draft_schools: 0, draft_scholarships: 0, draft_hot_topics: 1 }],
        'GET /admin/hot-topics': [200, { date: '2026-12-07', ai_enabled: false, topics: [{
          id: 1, topic_date: '2026-12-07', position: 1, title_ja: '入試', summary_ja: '要約です。', source_url: 'https://www.mext.go.jp/1.html',
          status: 'draft', published_at: null, vocab: [{ id: 1, word: '入試', reading: 'にゅうし', meaning_en: 'entrance exam', jlpt_level: 'N2' }],
        }] }],
      },
    })
    await screen.findByText('トピック 1')

    expect(englishWords()).toEqual([])
  })

  it('school page comments, signed in (form, report, delete, more)', async () => {
    await renderApp('/schools/minato-intl', {
      api: { ...API, ...signedInAs(makeUser({ display_name: 'さくら', preferred_lang: 'ja' })) },
    })
    await screen.findByText('駅から近いです。')
    screen.getAllByRole('button', { name: '通報' })[0].click()
    await screen.findByLabelText('通報の理由を教えてください')

    expect(englishWords()).toEqual([])
  })

  it('admin: reports and users', async () => {
    const admin = signedInAs(makeUser({ id: 1, display_name: 'さくら', role: 'admin', preferred_lang: 'ja' }))
    const summary = { pending_proposals: 0, draft_schools: 0, draft_scholarships: 0, draft_hot_topics: 0, open_reports: 1 }
    await renderApp('/admin/reports', {
      api: {
        ...API, ...admin, 'GET /admin/summary': [200, summary],
        'GET /admin/reports': [200, [{ id: 7, body: '宣伝です', status: 'visible', created_at: '2026-12-01T03:00:00Z',
          author_id: 4, author_name: null, target_type: 'school', target_id: 1, target_name: '港国際大学', target_path: '/schools/1',
          reports: [{ id: 1, reason: '広告', created_at: '2026-12-02T03:00:00Z', reporter_name: 'まい', status: 'open', action: null }] }]],
      },
    })
    await screen.findByText('宣伝です')
    expect(englishWords()).toEqual([])

    await renderApp('/admin/users', {
      api: {
        ...API, ...admin, 'GET /admin/summary': [200, summary],
        'GET /admin/users': [200, { items: [
          { id: 1, email: 'sakura@example.com', display_name: 'さくら', role: 'admin', is_active: true, email_verified: true, created_at: '2026-12-01T00:00:00Z', last_login_at: null },
          { id: 2, email: 'mai@example.com', display_name: 'まい', role: 'student', is_active: false, email_verified: false, created_at: '2026-12-01T00:00:00Z', last_login_at: null },
        ], total: 120, page: 1, per_page: 50 }],
      },
    })
    await screen.findByText('まい')
    expect(englishWords()).toEqual([])
  })

  it('admin: review changes', async () => {
    await renderApp('/admin/review', {
      api: {
        ...API,
        ...signedInAs(makeUser({ display_name: 'さくら', role: 'admin', preferred_lang: 'ja' })),
        'GET /admin/summary': [200, { pending_proposals: 2, draft_schools: 0, draft_scholarships: 0 }],
        'GET /admin/schools': [200, { items: [], total: 0, page: 1, per_page: 100 }],
        'GET /admin/proposals': [200, {
          items: [
            { id: 1, change_set_id: 's', target_table: 'majors', target_id: 10, target_label: '港国際大学 · 情報科学科', field: 'tuition_yearly', old_value: 1380000, new_value: 1400000, current_value: 1350000, source: 'admin_edit', evidence_url: null, evidence_quote: null, status: 'pending', created_by_name: 'さくら', created_at: '2026-11-30T00:00:00Z', reviewed_at: null },
            { id: 2, change_set_id: 's', target_table: 'majors', target_id: 10, target_label: '港国際大学 · 情報科学科', field: 'status', old_value: 'draft', new_value: 'published', current_value: 'draft', source: 'admin_edit', evidence_url: null, evidence_quote: null, status: 'pending', created_by_name: 'さくら', created_at: '2026-11-30T00:00:00Z', reviewed_at: null },
          ],
          total: 2, page: 1, per_page: 2,
        }],
      },
    })
    await screen.findByText(/提案後に変更されています/)

    expect(englishWords()).toEqual([])
  })

  it('admin: edit school (every field label, preview, campuses, majors)', async () => {
    const adminSchool = {
      ...SCHOOL, status: 'published', updated_at: '', pending: { city_ja: '渋谷区' },
      majors: [{ id: 10, code: 'cs', name_ja: '情報科学科', name_en: 'Computer Science', campus, status: 'draft', pending_count: 1 }],
      events: [{ id: 5, title_ja: '留学生向けオープンキャンパス', title_en: 'Open Campus', start_at: '2099-12-12T01:00:00Z', status: 'published', pending_count: 0 }],
    }
    await renderApp('/admin/schools/1', {
      api: {
        ...API,
        ...signedInAs(makeUser({ display_name: 'さくら', role: 'admin', preferred_lang: 'ja' })),
        'GET /admin/schools/1': [200, adminSchool],
        'GET /admin/summary': [200, { pending_proposals: 1, draft_schools: 0, draft_scholarships: 0 }],
      },
    })
    await screen.findByRole('button', { name: '変更を確認に送る' })
    await screen.findByText('渋谷区')

    // The live preview is hidden from screen readers but visible: check it too.
    expect(englishWords()).toEqual([])
  })
})
