'use client'

import { BadgeCheck, Loader2 } from 'lucide-react'
import { useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, NativeSelect } from '@/components/ui/field'
import { Tag } from '@/components/ui/status'
import { useAccount } from '@/context/AccountContext'
import { useT } from '@/context/I18nContext'
import { coreErrorMessage } from '@/services/deliveryLifecycle'
import { IDENTITY_DOCUMENT_TYPES, submitIdentityDocument, type IdentityDocumentType } from '@/services/accountService'

const MAX_BYTES = 8 * 1024 * 1024

/**
 * Vérification d'identité de la personne (ouverte à tous les livreurs dès le départ, D-262 Q19). Une fois vérifiée, le badge
 * « Identité vérifiée » est visible des clients ; une vérification vaut pour tous les profils de la personne.
 */
export function IdentityCard({ actorType = 'FREELANCER' }: { actorType?: 'FREELANCER' | 'PERMANENT_DELIVERER' }) {
  const t = useT()
  const { account, refresh } = useAccount()
  const file = useRef<HTMLInputElement>(null)
  const [documentType, setDocumentType] = useState<IdentityDocumentType>('NATIONAL_ID')
  const [chosen, setChosen] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!account) return null
  const status = account.identityStatus
  const canSubmit = status === 'PENDING' || status === 'REJECTED'

  const pick = (f: File | null) => {
    setError('')
    if (f && f.size > MAX_BYTES) {
      setChosen(null)
      setError(t('account.identity.too_big', { max: 8 }))
      return
    }
    setChosen(f)
  }

  const submit = async () => {
    if (!chosen) return
    setBusy(true)
    setError('')
    try {
      await submitIdentityDocument(chosen, documentType, actorType)
      setChosen(null)
      if (file.current) file.current.value = ''
      await refresh()
    } catch (e: any) {
      setError(coreErrorMessage(e, t('account.identity.error')))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          {status === 'VERIFIED' && <BadgeCheck className="h-5 w-5 text-ok" aria-hidden />}
          {t('account.identity.title')}
          <Tag tone={status === 'VERIFIED' ? 'ok' : status === 'REJECTED' ? 'bad' : 'warn'}>{t(`account.identity.status_${status.toLowerCase()}`)}</Tag>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {status === 'VERIFIED' && <p>{t('account.identity.verified_help')}</p>}
        {status === 'UNDER_REVIEW' && <p>{t('account.identity.under_review_help')}</p>}
        {status === 'REJECTED' && (
          <p role="alert" className="text-bad">{t('account.identity.rejected_help', { reason: account.identityRejection || '—' })}</p>
        )}
        {status === 'PENDING' && <p className="text-mute">{t('account.identity.pending_help')}</p>}
        {canSubmit && (
          <div className="space-y-3">
            <Field label={t('account.identity.document_type')}>
              <NativeSelect value={documentType} onChange={(e) => setDocumentType(e.target.value as IdentityDocumentType)}>
                {IDENTITY_DOCUMENT_TYPES.map((d) => (
                  <option key={d} value={d}>{t(`account.identity.doc_${d.toLowerCase()}`)}</option>
                ))}
              </NativeSelect>
            </Field>
            <Field label={t('account.identity.file')} hint={t('account.identity.file_hint')} error={error}>
              <input ref={file} type="file" accept="image/*,application/pdf" className="block w-full text-[13px]" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
            </Field>
            <Button loading={busy} disabled={!chosen} onClick={submit}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {t('account.identity.submit')}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
