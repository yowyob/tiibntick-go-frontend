'use client'

import { useT } from '@/context/I18nContext'
import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import { coreErrorMessage } from '@/services/deliveryLifecycle'
import {
  confirmWithdrawal, normalizeCmPhone, validateAmount, withdrawalChallenge, withdrawalsAvailable,
  type Challenge, type FieldErrors,
} from '@/services/walletService'
import { ConfirmCodeStep } from './ConfirmCodeStep'
import { appLocale } from '@/lib/formatDate'

/** Retirer vers un compte Mobile Money : numéro + montant → code de confirmation. */
export function WithdrawForm({ balance, onDone }: { balance: number; onDone: () => void }) {
  const tr = useT()
  const t = useT()
  const { toast } = useToast()
  const [available, setAvailable] = useState<boolean | null>(null)
  const [amount, setAmount] = useState('')
  const [phone, setPhone] = useState('')
  const [name, setName] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [challenge, setChallenge] = useState<Challenge | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => { withdrawalsAvailable().then(setAvailable) }, [])

  const data = () => ({ amount: Number(amount), phoneNumber: normalizeCmPhone(phone) ?? phone, recipientName: name })

  const start = async () => {
    const e: FieldErrors = {
      amount: validateAmount(amount, balance),
      phone: normalizeCmPhone(phone) ? undefined : tr('wallet.withdrawform.numero_mobile_money_invalide_ex'),
    }
    setErrors(e)
    if (e.amount || e.phone) return
    setBusy(true)
    try {
      setChallenge(await withdrawalChallenge(data()))
    } catch (err) {
      toast({ title: tr('wallet.withdrawform.retrait_impossible'), description: coreErrorMessage(err), variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  const confirm = async (code: string) => {
    if (!challenge) return
    setBusy(true)
    try {
      await confirmWithdrawal({ ...data(), challengeToken: challenge.challengeToken, code })
      toast({ title: tr('wallet.withdrawform.retrait_demande'), description: tr('wallet.withdrawform.retrait_demande_detail', { amount: Number(amount).toLocaleString(appLocale()), phone: data().phoneNumber }) })
      setChallenge(null); setAmount('')
      onDone()
    } catch (err) {
      toast({ title: tr('wallet.withdrawform.retrait_refuse'), description: coreErrorMessage(err), variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  if (available === null) return <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-accent-strong" /></div>
  if (!available) {
    return <Alert><AlertDescription>{t('wallet.withdrawform.les_retraits_sont_momentanement_indisponibles')}</AlertDescription></Alert>
  }

  if (challenge) {
    return (
      <ConfirmCodeStep
        challenge={challenge}
        busy={busy}
        summary={tr('wallet.withdrawform.retrait_de_fcfa_vers_le', { toLocaleString: Number(amount).toLocaleString(appLocale()), phoneNumber: data().phoneNumber })}
        onConfirm={confirm}
        onCancel={() => setChallenge(null)}
      />
    )
  }

  return (
    <div className="space-y-4">
      <div>
        <Label htmlFor="wd-amount">{t('wallet.withdrawform.montant_a_retirer_fcfa')}</Label>
        <Input id="wd-amount" type="number" inputMode="numeric" min={1} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={!!errors.amount} />
        <p className="mt-1 text-xs text-muted-foreground">{t('wallet.withdrawform.solde_disponible_fcfa', { toLocaleString: Math.floor(balance).toLocaleString(appLocale()) })}</p>
        {errors.amount && <p className="mt-1 text-xs text-red-600">{errors.amount}</p>}
      </div>
      <div>
        <Label htmlFor="wd-phone">{t('wallet.withdrawform.numero_mobile_money_qui_recoit')}</Label>
        <Input id="wd-phone" inputMode="tel" placeholder="6 70 00 00 00" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!!errors.phone} />
        {errors.phone && <p className="mt-1 text-xs text-red-600">{errors.phone}</p>}
      </div>
      <div>
        <Label htmlFor="wd-name">{t('wallet.withdrawform.nom_du_beneficiaire_facultatif')}</Label>
        <Input id="wd-name" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <Button className="bg-primary text-white hover:bg-primary/90" onClick={start} disabled={busy}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : tr('wallet.transferform.recevoir_le_code_de_confirmation')}
      </Button>
    </div>
  )
}
