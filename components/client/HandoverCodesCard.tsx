'use client'

import { CopyCode } from '@/components/ui/copy-code'
import { useCallback, useEffect, useState } from 'react'
import { KeyRound, Send, LockKeyhole } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useT } from '@/context/I18nContext'
import { recallPickupCode } from '@/lib/handoverCodeStore'
import { errorText } from '@/lib/client/errors'
import { ownerMayReadDeliveryCode, recipientErrorKey, recipientHoldsCode } from '@/lib/recipient'
import { type HandoverCodes, cachedNeedsOf, getHandoverCodes, needForAnnouncement } from '@/services/deliveryNeedService'
import { resendDeliveryCode } from '@/services/recipientService'

function Code({ label, hint, value }: { label: string; hint: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-md bg-background/70 p-2">
      <div className="min-w-0">
        <p className="text-xs font-medium text-foreground/90">{label}</p>
        <p className="text-[11px] text-muted-foreground">{hint}</p>
      </div>
      <CopyCode value={value} what={label} size="md" className="shrink-0" />
    </div>
  )
}

/**
 * Codes de remise d'une annonce attribuée : le code de retrait (au livreur quand il prend le colis) et le code de
 * livraison. Ce dernier ne s'affiche QUE si le Core dit que l'expéditeur le détient (`deliveryCodeHolder: OWNER`) ; quand le
 * destinataire seul le détient, l'expéditeur ne peut que le faire renvoyer. Rien n'est affiché si le Core ne donne rien.
 * `reloadKey` change quand le destinataire ou le lieu a changé : le Core a émis un nouveau code, on relit.
 */
export function HandoverCodesCard({ announcementId, userId, reloadKey = 0 }: { announcementId: string; userId?: string; reloadKey?: number }) {
  const t = useT()
  const [codes, setCodes] = useState<HandoverCodes | null>(null)
  const [needId, setNeedId] = useState<string | null>(null)
  const [resending, setResending] = useState(false)
  const [resent, setResent] = useState(false)
  const [resendFailure, setResendFailure] = useState<unknown>(undefined)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      let read: HandoverCodes | null = null
      let id: string | null = null
      if (userId) {
        try {
          const need = needForAnnouncement(await cachedNeedsOf(userId), announcementId)
          if (need) { id = need.id; read = await getHandoverCodes(need.id) }
        } catch { /* lecture impossible : on se rabat sur le code gardé */ }
      }
      if (cancelled) return
      const remembered = recallPickupCode(announcementId)
      setNeedId(id)
      setCodes(read ?? (remembered ? { pickupCode: remembered } : null))
      setResent(false)
    })()
    return () => { cancelled = true }
  }, [announcementId, userId, reloadKey])

  const resend = useCallback(async () => {
    if (!needId || resending) return
    setResending(true)
    setResendFailure(undefined)
    setResent(false)
    try {
      await resendDeliveryCode(needId)
      setResent(true)
    } catch (e) {
      // Pas de rejeu : l'expéditeur relit le refus et décide de redemander.
      setResendFailure(e)
    } finally {
      setResending(false)
    }
  }, [needId, resending])

  if (!codes) return null
  const showDelivery = ownerMayReadDeliveryCode(codes)
  const holdsByRecipient = recipientHoldsCode(codes) && !!needId
  if (!codes.pickupCode && !showDelivery && !holdsByRecipient) return null

  return (
    <div className="mt-3 space-y-2 rounded-lg border border-accent/40 bg-accent-soft p-3" data-testid="handover-codes">
      <p className="flex items-center gap-2 text-sm font-semibold text-accent-strong"><KeyRound className="h-4 w-4" />{t('client.handover.title')}</p>
      {codes.pickupCode && <Code label={t('client.handover.pickup')} hint={t('client.handover.pickup_hint')} value={codes.pickupCode} />}
      {showDelivery && codes.deliveryCode && <Code label={t('client.handover.delivery')} hint={t('client.handover.delivery_hint')} value={codes.deliveryCode} />}
      {holdsByRecipient && (
        <div className="space-y-2 rounded-md bg-background/70 p-2" data-testid="handover-recipient-holds">
          <p className="flex items-center gap-2 text-xs font-medium text-foreground/90"><LockKeyhole className="h-3.5 w-3.5" aria-hidden />{t('client.handover.recipient_holds')}</p>
          <p className="text-[11px] text-muted-foreground">{t('client.handover.recipient_holds_hint')}</p>
          {resent && <p role="status" className="text-[12px] text-ok" data-testid="handover-resent">{t('client.handover.resent')}</p>}
          {resendFailure !== undefined && (
            <p role="alert" className="text-[12px] text-bad" data-testid="handover-resend-failure">{recipientErrorKey(resendFailure) ? t(recipientErrorKey(resendFailure) as string) : errorText(resendFailure, t('recipient.err.generic'))}</p>
          )}
          <Button type="button" size="sm" variant="outline" onClick={() => void resend()} loading={resending} data-testid="handover-resend">
            <Send className="h-3.5 w-3.5" aria-hidden />{t('client.handover.resend')}
          </Button>
        </div>
      )}
    </div>
  )
}
