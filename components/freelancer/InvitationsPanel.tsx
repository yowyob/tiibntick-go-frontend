'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2, MailOpen } from 'lucide-react'
import { useT } from '@/context/I18nContext'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useToast } from '@/hooks/use-toast'
import { coreErrorMessage } from '@/services/deliveryLifecycle'
import { type NeedInvitation, acceptInvitation, declineInvitation, isOpen, listMyInvitations } from '@/services/needInvitationService'

/** Invitations reçues d'un client pour un besoin Go : à accepter ou refuser avant l'échéance (10 min). */
export function InvitationsPanel({ onAccepted }: { onAccepted?: () => void }) {
  const t = useT()
  const { toast } = useToast()
  const [items, setItems] = useState<NeedInvitation[]>([])
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    try { setItems((await listMyInvitations()).filter(isOpen)) } catch { setItems([]) }
  }, [])
  useEffect(() => {
    void load()
    const timer = setInterval(() => { if (!document.hidden) void load() }, 30_000)
    return () => clearInterval(timer)
  }, [load])

  const act = async (inv: NeedInvitation, accept: boolean) => {
    setBusy(inv.id)
    try {
      if (accept) { await acceptInvitation(inv.id); toast({ title: t('freelancer.invitations.accepted') }); onAccepted?.() }
      else { await declineInvitation(inv.id); toast({ title: t('freelancer.invitations.declined') }) }
    } catch (e) {
      toast({ title: t('freelancer.invitations.error'), description: coreErrorMessage(e), variant: 'destructive' })
    } finally {
      setBusy(null)
      await load()
    }
  }

  if (items.length === 0) return null
  return (
    <Card className="rounded-xl border border-accent/40 bg-accent-soft shadow-md">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base"><MailOpen className="w-5 h-5 text-accent-strong" />{t('freelancer.invitations.title')}</CardTitle>
        <CardDescription>{t('freelancer.invitations.help')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {items.map((inv) => (
          <div key={inv.id} className="rounded-lg border bg-background/70 p-3 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-semibold break-words">{inv.need?.title || t('freelancer.invitations.untitled')}</p>
              {inv.estimatedPrice != null && <span className="text-sm font-bold shrink-0">{Math.round(inv.estimatedPrice)} XAF</span>}
            </div>
            <p className="text-xs text-muted-foreground">{t('freelancer.invitations.remaining', { minutes: Math.max(1, Math.ceil(inv.remainingSeconds / 60)) })}</p>
            <div className="flex gap-2">
              <Button size="sm" disabled={busy === inv.id} onClick={() => act(inv, true)} className="bg-primary hover:bg-primary/90 text-white">
                {busy === inv.id ? <Loader2 className="w-4 h-4 animate-spin" /> : t('freelancer.invitations.accept')}
              </Button>
              <Button size="sm" variant="outline" disabled={busy === inv.id} onClick={() => act(inv, false)}>{t('freelancer.invitations.decline')}</Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
