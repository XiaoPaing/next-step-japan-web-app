import { describe, expect, it } from 'vitest'

import i18n from '@/i18n'

import { capacityText, commonsPage, quotaText } from './schoolDisplay'

const t = i18n.t.bind(i18n)

describe('capacity and international quota', () => {
  it('shows a number, "a few" (若干名) or nothing, and says when it is for the whole faculty', () => {
    expect(quotaText({ intl_quota: 20 }, t)).toBe('20 seats')
    expect(quotaText({ intl_quota: null, intl_quota_few: true }, t)).toBe('A few (若干名)')
    expect(quotaText({ intl_quota: 90, intl_quota_whole_faculty: true }, t)).toBe('90 seats (whole faculty)')
    expect(quotaText({ intl_quota: null, intl_quota_few: false }, t)).toBeNull()

    expect(capacityText({ capacity: 1200 }, t, 'en')).toBe('1,200')
    expect(capacityText({ capacity: 720, capacity_whole_faculty: true }, t, 'en')).toBe('720 (whole faculty)')
    expect(capacityText({ capacity: null }, t, 'en')).toBeNull()
  })

  it('in Japanese', async () => {
    await i18n.changeLanguage('ja')
    expect(quotaText({ intl_quota: null, intl_quota_few: true, intl_quota_whole_faculty: true }, t)).toBe('若干名（学部全体）')
    expect(quotaText({ intl_quota: 15 }, t)).toBe('15名')
  })
})

describe('commonsPage', () => {
  it('turns a Wikimedia image link into the photo’s page (photographer and licence)', () => {
    expect(
      commonsPage('https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2b/Okuma_Auditorium.jpg/1280px-Okuma_Auditorium.jpg'),
    ).toBe('https://commons.wikimedia.org/wiki/File:Okuma_Auditorium.jpg')
    expect(commonsPage('https://upload.wikimedia.org/wikipedia/commons/4/48/Photo.jpg')).toBe(
      'https://commons.wikimedia.org/wiki/File:Photo.jpg',
    )
    expect(commonsPage('https://www.teu.ac.jp/albums/486/abm00001033.webp')).toBeNull()
  })
})
