'use client'

import { useT } from '@/context/I18nContext'
import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { useToast } from '@/hooks/use-toast'
import { coreErrorMessage } from '@/services/deliveryLifecycle'
import { PAYMENT_OPTIONS, rechargeWallet, validateRecharge, type FieldErrors } from '@/services/walletService'
import { appLocale } from '@/lib/formatDate'

const QUICK_AMOUNTS = [1000, 2000, 5000, 10000]

/** Recharge du portefeuille : on choisit un moyen de paiement, les codes techniques du Kernel restent cachés. */
export function RechargeForm({ onStarted }: { onStarted: () => void }) {
  const tr = useT()
  const t = useT()
  const { toast } = useToast()
  const [optionId, setOptionId] = useState(PAYMENT_OPTIONS[0].id)
  const [amount, setAmount] = useState('')
  const [phone, setPhone] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [busy, setBusy] = useState(false)
  const option = PAYMENT_OPTIONS.find((o) => o.id === optionId)!

  const submit = async () => {
    const v = validateRecharge({ amount, option, phone })
    setErrors(v.errors)
    if (!v.ok) return
    setBusy(true)
    try {
      const order = await rechargeWallet({
        amount: Number(amount),
        provider: option.provider,
        method: option.method,
        payerReference: v.payerReference,
      })
      if (order.redirectUrl) {
        toast({ title: tr('wallet.rechargeform.recharge_initiee'), description: tr('wallet.rechargeform.terminez_le_paiement_sur_la') })
        window.open(order.redirectUrl, '_blank', 'noopener')
      } else {
        toast({ title: tr('wallet.rechargeform.recharge_initiee'), description: tr('wallet.rechargeform.validez_la_demande_de_paiement') })
      }
      setAmount('')
      onStarted()
    } catch (e) {
      toast({ title: tr('wallet.rechargeform.recharge_refusee'), description: coreErrorMessage(e), variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <Label className="mb-2 block">{t('wallet.rechargeform.moyen_de_paiement')}</Label>
        <RadioGroup value={optionId} onValueChange={(v) => setOptionId(v as typeof optionId)} className="grid gap-2 sm:grid-cols-2">
          {PAYMENT_OPTIONS.map((o) => (
            <label key={o.id} htmlFor={`opt-${o.id}`} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${optionId === o.id ? 'border-accent/40 bg-accent-soft' : ''}`}>
              <RadioGroupItem id={`opt-${o.id}`} value={o.id} className="mt-1" />
              <span className="text-sm"><span className="block font-semibold">{o.label}</span><span className="text-muted-foreground">{o.hint}</span></span>
            </label>
          ))}
        </RadioGroup>
      </div>

      <div>
        <Label htmlFor="rc-amount">{t('wallet.rechargeform.montant_a_ajouter_fcfa')}</Label>
        <Input id="rc-amount" type="number" inputMode="numeric" min={1} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={!!errors.amount} />
        <div className="mt-2 flex flex-wrap gap-2">
          {QUICK_AMOUNTS.map((a) => (
            <Button key={a} type="button" size="sm" variant="outline" onClick={() => setAmount(String(a))}>{a.toLocaleString(appLocale())}</Button>
          ))}
        </div>
        {errors.amount && <p className="mt-1 text-xs text-red-600">{errors.amount}</p>}
      </div>

      {option.needsPhone && (
        <div>
          <Label htmlFor="rc-phone">{t('wallet.rechargeform.numero_mobile_money_a_debiter')}</Label>
          <Input id="rc-phone" inputMode="tel" placeholder="6 70 00 00 00" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!!errors.phone} />
          <p className="mt-1 text-xs text-muted-foreground">{t('wallet.rechargeform.le_numero_qui_recevra_la')}</p>
          {errors.phone && <p className="mt-1 text-xs text-red-600">{errors.phone}</p>}
        </div>
      )}

      <Button className="bg-primary text-white hover:bg-primary/90" onClick={submit} disabled={busy}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : tr('client.clientdeliveries.recharger_mon_portefeuille')}
      </Button>
    </div>
  )
}
