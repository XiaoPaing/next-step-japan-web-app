import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { ImportResult } from '@/lib/admin'
import { type Call, makeUser, signedInAs } from '@/test/mockApi'
import { renderApp } from '@/test/render'

const user = userEvent.setup()

const COLUMNS = {
  schools: [{ name: 'slug', required: true }, { name: 'type', required: true }, { name: 'name_ja', required: true }],
  campuses: [], majors: [], admissions: [], scholarships: [], open_campus_events: [],
}

function result(overrides: Partial<ImportResult> = {}): ImportResult {
  return {
    dry_run: true, job_id: null, rows_total: 4, created: 2, updated: 0, proposed: 1, unchanged: 0, failed: 1,
    errors: [{ row: 3, column: 'prefecture', message: 'Must be one of: aichi, akita, ...' }],
    ...overrides,
  }
}

type Routes = Record<string, [number, unknown] | ((c: Call) => [number, unknown])>
function renderImport(api: Routes = {}) {
  return renderApp('/admin/import', {
    api: {
      ...signedInAs(makeUser({ role: 'admin' })),
      'GET /admin/summary': [200, { pending_proposals: 0, draft_schools: 0, draft_scholarships: 0 }],
      'GET /admin/imports/columns': [200, COLUMNS],
      'GET /admin/imports': [200, []],
      ...api,
    },
  })
}

const csvFile = () => new File(['slug,type,name_ja\nnew-school,vocational,新しい学校\n'], 'schools.csv', { type: 'text/csv' })

describe('CSV import page', () => {
  it('checks a file first: counts and row errors, nothing saved', async () => {
    const { api } = await renderImport({ 'POST /admin/imports': [200, result()] })

    await user.upload(await screen.findByLabelText(/CSV file/), csvFile())
    await user.click(screen.getByRole('button', { name: 'Check file' }))

    expect(await screen.findByText('Checked 4 rows. Nothing was saved yet.')).toBeInTheDocument()
    expect(api.calls('POST /admin/imports')[0].body).toEqual({ kind: 'schools', dry_run: 'true', file: 'schools.csv' })
    const stat = (label: string) => screen.getByText(label).closest('div')!
    expect(stat('New drafts')).toHaveTextContent('2')
    expect(stat('Sent to review')).toHaveTextContent('1')
    expect(stat('Rows with errors')).toHaveTextContent('1')
    const table = screen.getByRole('table', { name: 'Rows with errors (skipped)' })
    const row = within(table).getByText('prefecture').closest('tr')!
    expect(row).toHaveTextContent('3')
    expect(row).toHaveTextContent('Must be one of')
    // A preview has no "go to review" button: nothing was sent yet
    expect(screen.queryByRole('link', { name: 'Go to Review changes' })).not.toBeInTheDocument()
  })

  it('imports for real, then offers Review changes', async () => {
    const { api } = await renderImport({
      'POST /admin/imports': [200, result({ dry_run: false, job_id: 7, failed: 0, errors: [] })],
    })

    await user.selectOptions(await screen.findByLabelText(/What to import/), 'schools')
    await user.upload(screen.getByLabelText(/CSV file/), csvFile())
    await user.click(screen.getByRole('button', { name: 'Import' }))

    expect(await screen.findByText('Imported 4 rows.')).toBeInTheDocument()
    expect(api.calls('POST /admin/imports')[0].body).toMatchObject({ dry_run: 'false' })
    expect(screen.getByRole('link', { name: 'Go to Review changes' })).toHaveAttribute('href', '/admin/review')
  })

  it('explains wrong columns', async () => {
    await renderImport({
      'POST /admin/imports': [422, { error: { code: 'csv_header', message: 'x', details: { missing: ['type'], unknown: ['colour'] } } }],
    })

    await user.upload(await screen.findByLabelText(/CSV file/), csvFile())
    await user.click(screen.getByRole('button', { name: 'Check file' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('The columns don’t match the template.')
    expect(alert).toHaveTextContent('Missing: type')
    expect(alert).toHaveTextContent('Not in the template: colour')
  })

  it('buttons wait for a file', async () => {
    await renderImport()

    expect(await screen.findByRole('button', { name: 'Check file' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Import' })).toBeDisabled()
  })

  it('downloads a template that Excel opens correctly', async () => {
    let saved: Blob | undefined
    URL.createObjectURL = vi.fn((blob: Blob) => {
      saved = blob
      return 'blob:template'
    })
    URL.revokeObjectURL = vi.fn()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await renderImport()

    await user.click(await screen.findByRole('button', { name: 'Download template' }))

    const bytes = new Uint8Array(await saved!.arrayBuffer())
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]) // the UTF-8 BOM
    expect(new TextDecoder().decode(bytes.slice(3))).toBe('slug,type,name_ja\r\n')
  })

  it('shows the import history', async () => {
    await renderImport({
      'GET /admin/imports': [200, [{
        id: 7, target_table: 'majors', filename: 'majors-2027.csv', status: 'succeeded', rows_total: 10,
        rows_ok: 9, rows_failed: 1, started_at: '2026-11-30T00:00:00Z', finished_at: null,
        started_by_name: 'Admin Hset', error_log: [],
      }]],
    })

    const row = (await screen.findByText('majors-2027.csv')).closest('tr')!
    expect(row).toHaveTextContent('Majors')
    expect(row).toHaveTextContent('9 ok')
    expect(row).toHaveTextContent('1 error')
    expect(row).toHaveTextContent('Admin Hset')
  })
})
