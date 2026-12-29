'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2, Scale } from 'lucide-react'
import { useT } from '@/context/I18nContext'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import { coreErrorMessage } from '@/services/deliveryLifecycle'
import {
  type CashClosure,
  type Debt,
  type ExpectedCash,
  type RepayChallenge,
  closeMyCash,
  confirmRepay,
  debtReasonKey,
  getExpectedCash,
  isOpenDebt,
  listMyDebts,
  startRepay,
} from '@/services/cashClosureService'

const fmt = (n?: number) => (n == null ? '0' : Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' '))

/**
 * Caisse du livreur : ce qu'il doit remettre, la clôture avec le montant réellement remis (écart noté ou dette), et ses
 * dettes à rembourser par code. Rien n'est affiché sans espèces à clôturer ni dette ouverte.
 */
export function CashClosurePanel({ onChanged }: { onChanged?: () => void }) {
  const t = useT()
  const { toast } = useToast()
  const [expected, setExpected] = useState<ExpectedCash | null>(null)
  const [debts, setDebts] = useState<Debt[]>([])
  const [closing, setClosing] = useState(false)
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [result, setResult] = useState<CashClosure | null>(null)
  const [repay, setRepay] = useState<{ debt: Debt; challenge: RepayChallenge } | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [e, d] = await Promise.allSettled([getExpectedCash(), listMyDebts()])
    setExpected(e.status === 'fulfilled' && e.value.expected > 0 ? e.value : null)
    setDebts(d.status === 'fulfilled' ? d.value.filter(isOpenDebt) : [])
  }, [])
  useEffect(() => { void load() }, [load])

  const parsed = Number(amount.replace(/\s/g, ''))
  const validAmount = amount.trim() !== '' && Number.isFinite(parsed) && parsed >= 0

  const submitClosure = async () => {
    if (!validAmount || busy) return
    setBusy('close')
    try {
      const closure = await closeMyCash(parsed, note)
      setResult(closure)
      setClosing(false)
      setAmount('')
      setNote('')
      await load()
      onChanged?.()
    } catch (e) {
      toast({ title: t('freelancer.cashclosure.close_error'), description: coreErrorMessage(e), variant: 'destructive' })
    } finally {
      setBusy(null)
    }
  }

  const beginRepay = async (debt: Debt) => {
    setBusy(debt.id)
    try {
      setRepay({ debt, challenge: await startRepay(debt.id) })
      setCode('')
    } catch (e) {
      toast({ title: t('freelancer.cashclosure.repay_start_error'), description: coreErrorMessage(e), variant: 'destructive' })
    } finally {
      setBusy(null)
    }
  }

  const confirmRepayment = async () => {
    if (!repay || busy) return
    setBusy(repay.debt.id)
    try {
      await confirmRepay(repay.debt.id, repay.challenge.challengeToken, code.trim())
      toast({ title: t('freelancer.cashclosure.repay_done') })
      setRepay(null)
      await load()
      onChanged?.()
    } catch (e) {
      toast({ title: t('freelancer.cashclosure.repay_error'), description: coreErrorMessage(e), variant: 'destructive' })
    } finally {
      setBusy(null)
    }
  }

  if (!expected && debts.length === 0 && !result) return null

  return (
    <>
      <Card className="rounded-xl border border-amber-300 bg-amber-50/60 shadow-md">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base"><Scale className="w-5 h-5 text-amber-600" />{t('freelancer.cashclosure.title')}</CardTitle>
          <CardDescription>{t('freelancer.cashclosure.help')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {result && (
            <p role="status" className="text-sm" data-testid="closure-result">
              {result.status === 'CASE_OPENED'
                ? t('freelancer.cashclosure.result_debt', { amount: fmt(result.variance), currency: result.currency })
                : result.variance > 0
                  ? t('freelancer.cashclosure.result_noted', { amount: fmt(result.variance), currency: result.currency })
                  : t('freelancer.cashclosure.result_ok')}
            </p>
          )}
          {expected && (
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="font-semibold">{t('freelancer.cashclosure.expected', { amount: fmt(expected.expected), currency: expected.currency })}</span>
              <Button size="sm" variant="outline" onClick={() => { setResult(null); setAmount(String(Math.round(expected.expected))); setClosing(true) }}>
                {t('freelancer.cashclosure.close')}
              </Button>
            </div>
          )}
          {debts.map((d) => (
            <div key={d.id} className="flex items-center justify-between gap-3 text-sm">
              <span className="font-semibold">{fmt(d.amount)} {d.currency}</span>
              <span className="text-xs text-muted-foreground truncate">{t(debtReasonKey(d.reason))}</span>
              <Button size="sm" variant="outline" disabled={busy === d.id} onClick={() => beginRepay(d)}>
                {busy === d.id ? <Loader2 className="w-4 h-4 animate-spin" /> : t('freelancer.cashclosure.repay')}
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <Dialog open={closing} onOpenChange={(o) => { if (!o && !busy) setClosing(false) }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('freelancer.cashclosure.dialog_title')}</DialogTitle>
            <DialogDescription>{t('freelancer.cashclosure.dialog_description', { amount: fmt(expected?.expected), currency: expected?.currency ?? 'XAF' })}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="closure-amount">{t('freelancer.cashclosure.amount')}</Label>
              <Input id="closure-amount" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d\s]/g, ''))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="closure-note">{t('freelancer.cashclosure.note')}</Label>
              <Input id="closure-note" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={!!busy} onClick={() => setClosing(false)}>{t('payment.selection.cancel')}</Button>
            <Button disabled={!validAmount || !!busy} onClick={submitClosure} className="bg-primary hover:bg-primary/90 text-white">
              {busy === 'close' ? <Loader2 className="w-4 h-4 animate-spin" /> : t('freelancer.cashclosure.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!repay} onOpenChange={(o) => { if (!o && !busy) setRepay(null) }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('freelancer.cashclosure.repay_dialog_title')}</DialogTitle>
            <DialogDescription>{t('freelancer.cashclosure.repay_dialog_description', { amount: fmt(repay?.debt.amount), currency: repay?.debt.currency ?? 'XAF' })}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="repay-code">{t('freelancer.cashremit.code')}{repay?.challenge.codePreview ? ` (${repay.challenge.codePreview})` : ''}</Label>
            <Input id="repay-code" inputMode="numeric" autoComplete="one-time-code" value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="text-center tracking-[0.4em] text-lg" />
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={!!busy} onClick={() => setRepay(null)}>{t('payment.selection.cancel')}</Button>
            <Button disabled={code.trim().length < 4 || !!busy} onClick={confirmRepayment} className="bg-primary hover:bg-primary/90 text-white">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : t('freelancer.cashclosure.repay_confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
