'use client'

import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'
import { useT } from '@/context/I18nContext'
import { sendSupportMessage } from '@/services/accountService'

const MAX = 2000

/** Écrire au support : la seule action encore ouverte à une personne bannie ou suspendue. */
export function SupportMessageDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useT()
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  const close = (next: boolean) => {
    onOpenChange(next)
    if (!next) {
      setSent(false)
      setError('')
    }
  }

  const send = async () => {
    setBusy(true)
    setError('')
    try {
      await sendSupportMessage(body)
      setSent(true)
      setBody('')
    } catch (e: any) {
      // 409 : plus de 5 messages dans l'heure. Les saisies restent dans la fenêtre pour un nouvel essai.
      setError(e?.response?.status === 409 ? t('account.support.too_many') : t('account.support.error'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('account.support.title')}</DialogTitle>
          <DialogDescription>{t('account.support.intro')}</DialogDescription>
        </DialogHeader>
        {sent ? (
          <p role="status" className="text-sm text-ink">{t('account.support.sent')}</p>
        ) : (
          <Field label={t('account.support.label')} error={error} hint={t('account.support.hint', { max: MAX })}>
            <Textarea value={body} maxLength={MAX} rows={5} onChange={(e) => setBody(e.target.value)} />
          </Field>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)}>{t('account.close')}</Button>
          {!sent && <Button loading={busy} disabled={!body.trim()} onClick={send}>{t('account.support.send')}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
