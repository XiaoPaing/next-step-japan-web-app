/**
 * Form state + saving, shared by every admin edit page.
 *
 *   const editor = useRecordEditor({ sections, kind: 'majors', record, createUrl, onCreated })
 *   <AdminForm values={editor.values} onChange={editor.setValue} errors={editor.errors} ... />
 *   <button onClick={editor.save}>...
 *
 * New record: POST with every field. Existing record: PATCH with only the changed
 * fields. The API then saves a draft directly or sends a published record to review.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { currentLanguage } from '@/i18n'
import { api, ApiError } from '@/lib/api'
import { type AdminKind, type AdminRecord, recordPath, type SaveResult } from '@/lib/admin'
import {
  changedFields,
  type FormValue,
  type FormValues,
  missingRequired,
  type Section,
  toApiValues,
  toFormValues,
} from '@/lib/adminFields'
import { errorMessage, fieldErrors } from '@/lib/errors'

export interface Notice {
  tone: 'success' | 'error'
  text: string
}

interface Options {
  sections: Section[]
  kind: AdminKind
  /** null = creating a new record */
  record: AdminRecord | null
  /** Where to POST a new record, e.g. "/admin/schools/1/majors" */
  createUrl?: string
  onCreated?: (record: AdminRecord) => void
}

export function useRecordEditor({ sections, kind, record, createUrl, onCreated }: Options) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [values, setValues] = useState<FormValues>(() => toFormValues(sections, record))
  // What the form is compared with to find changes. After "send to review" it
  // becomes the sent values, so the same change isn't sent twice.
  const [baseline, setBaseline] = useState<FormValues>(values)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState<Notice | null>(null)
  const dirty = changedFields(sections, baseline, values)

  const mutation = useMutation({
    mutationFn: async () => {
      if (!record) {
        return { created: await api.post<AdminRecord>(createUrl!, toApiValues(sections, values)) }
      }
      const body = toApiValues(sections, values, dirty)
      return { result: await api.patch<SaveResult>(recordPath(kind, record.id), body) }
    },
    onSuccess: ({ created, result }) => {
      void queryClient.invalidateQueries({ queryKey: ['admin'] })
      setErrors({})
      if (created) {
        onCreated?.(created)
        return
      }
      setBaseline(values)
      if (!result || result.changed_fields.length === 0) {
        setNotice({ tone: 'success', text: t('admin.nothingToSave') })
      } else if (result.applied) {
        setNotice({ tone: 'success', text: t('admin.saved') })
      } else {
        setNotice({ tone: 'success', text: t('admin.sentToReview', { count: result.changed_fields.length }) })
      }
    },
    onError: (error) => {
      const fields = fieldErrors(error, t, currentLanguage())
      // 409 (slug or code already used) also names the field
      if (error instanceof ApiError && error.status === 409) {
        const json = (error.details as { json?: Record<string, string[]> } | undefined)?.json ?? {}
        for (const name of Object.keys(json)) fields[name] = t('admin.alreadyUsed')
      }
      setErrors(fields)
      setNotice({
        tone: 'error',
        text: Object.keys(fields).length > 0 ? t('admin.fixFields') : errorMessage(error, t),
      })
    },
  })

  function setValue(name: string, value: FormValue) {
    setValues((current) => ({ ...current, [name]: value }))
    setNotice(null)
  }

  function save() {
    const missing = missingRequired(sections, values)
    if (missing.length > 0) {
      setErrors(Object.fromEntries(missing.map((name) => [name, t('form.required')])))
      setNotice({ tone: 'error', text: t('admin.fixFields') })
      return
    }
    mutation.mutate()
  }

  return {
    values,
    setValue,
    errors,
    notice,
    dirty,
    save,
    saving: mutation.isPending,
    isNew: record === null,
    isDraft: record?.status === 'draft',
  }
}
