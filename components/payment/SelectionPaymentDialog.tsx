'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, ShieldCheck } from 'lucide-react'
import { useT } from '@/context/I18nContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { coreErrorMessage } from '@/services/deliveryLifecycle'
import type { AnnouncementResponseDTO } from '@/services/announcementService'
import {
  type SelectionChallenge,
  type SelectionResult,
  codesRequired,
  confirmSelection,
  startSelection,
} from '@/services/selectionPaymentService'

const fmt = (n?: number) => (n == null ? '' : Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' '))

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  announcementId: string
  /** Id de la réponse du livreur (= `subscriptionId` de la candidature). */
  responseId: string
  courierName: string
  onDone: (result: SelectionResult) => void
}

/**
 * Choix d'un livreur avec sécurisation du prix : défi (le Kernel envoie un code), saisie du code,
 * confirmation, puis élection. Espèces : confirmation sans code.
 */
export function SelectionPaymentDialog({ open, onOpenChange, announcementId, responseId, courierName, onDone }: Props) {
  const t = useT()
  const [challenge, setChallenge] = useState<SelectionChallenge | null>(null)
  const [code, setCode] = useState('')
  const [guaranteeCode, setGuaranteeCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Une intention de paiement ne se crée qu'une fois à la fois (le double déclenchement du mode développement en créait deux).
  const starting = useRef(false)

  const begin = useCallback(async () => {
    if (starting.current) return
    starting.current = true
    setLoading(true)
    setError(null)
    setChallenge(null)
    setCode('')
    setGuaranteeCode('')
    try {
      setChallenge(await startSelection(announcementId, responseId))
    } catch (e) {
      setError(`${t('payment.selection.start_error')} — ${coreErrorMessage(e)}`)
    } finally {
      starting.current = false
      setLoading(false)
    }
  }, [announcementId, responseId, t])

  useEffect(() => {
    if (open) void begin()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, announcementId, responseId])

  const need = challenge ? codesRequired(challenge) : { price: false, guarantee: false }
  const ready =
    !!challenge &&
    (!need.price || code.trim().length >= 4) &&
    (!need.guarantee || guaranteeCode.trim().length >= 4)

  const confirm = async () => {
    if (!challenge) return
    setSubmitting(true)
    setError(null)
    try {
      const result = await confirmSelection(announcementId, responseId, {
        intentId: challenge.intentId,
        challengeToken: challenge.challengeToken,
        code: need.price ? code.trim() : undefined,
        guaranteeChallengeToken: challenge.guarantee?.challengeToken,
        guaranteeCode: need.guarantee ? guaranteeCode.trim() : undefined,
      })
      onDone(result)
    } catch (e: any) {
      const status = e?.response?.status
      setError(`${t('payment.selection.confirm_error')} — ${status === 410 ? t('payment.selection.expired') : coreErrorMessage(e)}`)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!submitting) onOpenChange(o) }}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><ShieldCheck className="w-5 h-5 text-accent-strong" />{t('payment.selection.title')}</DialogTitle>
          <DialogDescription>{t('payment.selection.description')}</DialogDescription>
        </DialogHeader>

        {loading && (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin text-accent-strong" />{t('payment.selection.preparing')}
          </div>
        )}

        {challenge && (
          <div className="space-y-4">
            <dl className="rounded-lg border border-border bg-muted/40 p-3 text-sm space-y-1.5">
              <div className="flex justify-between"><dt className="text-muted-foreground">{t('payment.selection.courier')}</dt><dd className="font-medium">{courierName}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">{t('payment.selection.amount')}</dt><dd className="font-bold text-green-600">{fmt(challenge.amount)} {challenge.currency}</dd></div>
              {challenge.platformShare != null && (
                <div className="flex justify-between"><dt className="text-muted-foreground">{t('payment.selection.platform_share')}</dt><dd>{fmt(challenge.platformShare)} {challenge.currency}</dd></div>
              )}
              {challenge.courierShare != null && (
                <div className="flex justify-between"><dt className="text-muted-foreground">{t('payment.selection.courier_share')}</dt><dd>{fmt(challenge.courierShare)} {challenge.currency}</dd></div>
              )}
            </dl>

            {challenge.mode === 'CASH' && <p className="text-sm text-muted-foreground">{t('payment.selection.cash_notice')}</p>}
            {challenge.mode === 'FUND' && <p className="text-sm text-muted-foreground">{t('payment.selection.fund_notice')}</p>}

            {need.price && (
              <div className="space-y-1.5">
                <p className="text-xs text-muted-foreground">{t('payment.selection.code_sent')}{challenge.codePreview ? ` (${challenge.codePreview})` : ''}</p>
                <Label htmlFor="sel-code">{t('payment.selection.code_label')}</Label>
                <Input id="sel-code" inputMode="numeric" autoComplete="one-time-code" value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="text-center tracking-[0.4em] text-lg" />
              </div>
            )}

            {need.guarantee && challenge.guarantee && (
              <div className="space-y-1.5">
                <p className="text-xs text-amber-700">
                  {t('payment.selection.guarantee_notice', { amount: fmt(challenge.guarantee.amount), currency: challenge.currency })}
                </p>
                <Label htmlFor="sel-guarantee">{t('payment.selection.guarantee_code_label')}{challenge.guarantee.codePreview ? ` (${challenge.guarantee.codePreview})` : ''}</Label>
                <Input id="sel-guarantee" inputMode="numeric" autoComplete="one-time-code" value={guaranteeCode}
                  onChange={(e) => setGuaranteeCode(e.target.value.replace(/\D/g, ''))} className="text-center tracking-[0.4em] text-lg" />
              </div>
            )}
          </div>
        )}

        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

        <DialogFooter className="gap-2">
          <Button variant="outline" disabled={submitting} onClick={() => onOpenChange(false)}>{t('payment.selection.cancel')}</Button>
          {error && !challenge ? (
            <Button onClick={begin}>{t('payment.selection.retry')}</Button>
          ) : (
            <Button disabled={!ready || submitting} onClick={confirm} className="bg-primary text-white">
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : t('payment.selection.confirm')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export type { AnnouncementResponseDTO }
