'use client'

import { useCallback, useEffect, useState } from 'react'
import { Banknote, Loader2 } from 'lucide-react'
import { useT } from '@/context/I18nContext'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import { coreErrorMessage } from '@/services/deliveryLifecycle'
import {
  type CashCollection,
  type RemitChallenge,
  confirmRemit,
  listMyCashCollections,
  owed,
  startRemit,
} from '@/services/cashCollectionService'

const fmt = (n?: number) => (n == null ? '0' : Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' '))

/** Espèces encaissées dont le livreur doit encore reverser la part de la plateforme (rien n'est affiché sans dette). */
export function CashRemitPanel({ onChanged }: { onChanged?: () => void }) {
  const t = useT()
  const { toast } = useToast()
  const [items, setItems] = useState<CashCollection[]>([])
  const [target, setTarget] = useState<{ item: CashCollection; challenge: RemitChallenge } | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setItems((await listMyCashCollections()).filter((c) => owed(c) > 0))
    } catch {
      setItems([])
    }
  }, [])
  useEffect(() => { void load() }, [load])

  const begin = async (item: CashCollection) => {
    setBusy(item.deliveryId)
    try {
      setTarget({ item, challenge: await startRemit(item.deliveryId) })
      setCode('')
    } catch (e) {
      toast({ title: t('freelancer.cashremit.start_error'), description: coreErrorMessage(e), variant: 'destructive' })
    } finally {
      setBusy(null)
    }
  }

  const confirm = async () => {
    if (!target) return
    setBusy(target.item.deliveryId)
    try {
      await confirmRemit(target.item.deliveryId, target.challenge.challengeToken, code.trim())
      toast({ title: t('freelancer.cashremit.done') })
      setTarget(null)
      await load()
      onChanged?.()
    } catch (e) {
      toast({ title: t('freelancer.cashremit.confirm_error'), description: coreErrorMessage(e), variant: 'destructive' })
    } finally {
      setBusy(null)
    }
  }

  if (items.length === 0) return null

  return (
    <>
      <Card className="rounded-xl border border-amber-300 bg-amber-50/60 shadow-md">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base"><Banknote className="w-5 h-5 text-amber-600" />{t('freelancer.cashremit.title')}</CardTitle>
          <CardDescription>{t('freelancer.cashremit.help')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {items.map((c) => (
            <div key={c.deliveryId} className="flex items-center justify-between gap-3 text-sm">
              <span className="font-semibold">{fmt(owed(c))} {c.currency}</span>
              <span className="text-xs text-muted-foreground truncate">{c.deliveryId.slice(0, 8)}</span>
              <Button size="sm" variant="outline" disabled={busy === c.deliveryId} onClick={() => begin(c)}>
                {busy === c.deliveryId ? <Loader2 className="w-4 h-4 animate-spin" /> : t('freelancer.cashremit.remit')}
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <Dialog open={!!target} onOpenChange={(o) => { if (!o && !busy) setTarget(null) }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('freelancer.cashremit.dialog_title')}</DialogTitle>
            <DialogDescription>{t('freelancer.cashremit.dialog_description', { amount: fmt(target ? owed(target.item) : 0), currency: target?.item.currency ?? 'XAF' })}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="remit-code">{t('freelancer.cashremit.code')}{target?.challenge.codePreview ? ` (${target.challenge.codePreview})` : ''}</Label>
            <Input id="remit-code" inputMode="numeric" autoComplete="one-time-code" value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="text-center tracking-[0.4em] text-lg" />
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={!!busy} onClick={() => setTarget(null)}>{t('payment.selection.cancel')}</Button>
            <Button disabled={code.trim().length < 4 || !!busy} onClick={confirm} className="bg-primary hover:bg-primary/90 text-white">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : t('freelancer.cashremit.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
