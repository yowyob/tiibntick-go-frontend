'use client'

import { CopyCode } from '@/components/ui/copy-code'
import { useEffect, useState } from 'react'
import { KeyRound } from 'lucide-react'
import { useT } from '@/context/I18nContext'
import { recallPickupCode } from '@/lib/handoverCodeStore'
import { type HandoverCodes, getHandoverCodes, listMyNeeds, needForAnnouncement } from '@/services/deliveryNeedService'

const needsCache = new Map<string, { at: number; data: Promise<Awaited<ReturnType<typeof listMyNeeds>>> }>()
const TTL_MS = 30_000

function needsOf(userId: string) {
  const hit = needsCache.get(userId)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.data
  const data = listMyNeeds(userId).catch(() => [])
  needsCache.set(userId, { at: Date.now(), data })
  return data
}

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
 * livraison (au destinataire, qui le donne au livreur). Rien n'est affiché si le Core ne les donne pas.
 */
export function HandoverCodesCard({ announcementId, userId }: { announcementId: string; userId?: string }) {
  const t = useT()
  const [codes, setCodes] = useState<HandoverCodes | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      let read: HandoverCodes | null = null
      if (userId) {
        try {
          const need = needForAnnouncement(await needsOf(userId), announcementId)
          if (need) read = await getHandoverCodes(need.id)
        } catch { /* lecture impossible : on se rabat sur le code gardé */ }
      }
      if (cancelled) return
      const remembered = recallPickupCode(announcementId)
      setCodes(read ?? (remembered ? { pickupCode: remembered } : null))
    })()
    return () => { cancelled = true }
  }, [announcementId, userId])

  if (!codes || (!codes.pickupCode && !codes.deliveryCode)) return null

  return (
    <div className="mt-3 space-y-2 rounded-lg border border-accent/40 bg-accent-soft p-3">
      <p className="flex items-center gap-2 text-sm font-semibold text-accent-strong"><KeyRound className="h-4 w-4" />{t('client.handover.title')}</p>
      {codes.pickupCode && <Code label={t('client.handover.pickup')} hint={t('client.handover.pickup_hint')} value={codes.pickupCode} />}
      {codes.deliveryCode && <Code label={t('client.handover.delivery')} hint={t('client.handover.delivery_hint')} value={codes.deliveryCode} />}
    </div>
  )
}
