'use client'

import { useT } from '@/context/I18nContext'
import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import { coreErrorMessage } from '@/services/deliveryLifecycle'
import {
  confirmTransfer, transferChallenge, validateAmount,
  type Challenge, type FieldErrors,
} from '@/services/walletService'
import { ConfirmCodeStep } from './ConfirmCodeStep'
import { appLocale } from '@/lib/formatDate'

/** Envoyer de l'argent à un autre portefeuille TiiBnTick : code du destinataire → code de confirmation. */
export function TransferForm({ balance, onDone }: { balance: number; onDone: () => void }) {
  const tr = useT()
  const t = useT()
  const { toast } = useToast()
  const [recipientCode, setRecipientCode] = useState('')
  const [amount, setAmount] = useState('')
  const [reference, setReference] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [challenge, setChallenge] = useState<Challenge | null>(null)
  const [busy, setBusy] = useState(false)

  const input = () => ({ recipientCode, amount: Number(amount), reference })

  const start = async () => {
    const e: FieldErrors = {
      amount: validateAmount(amount, balance),
      recipientCode: recipientCode.trim() ? undefined : tr('wallet.transferform.saisissez_le_code_de_reception'),
    }
    setErrors(e)
    if (e.amount || e.recipientCode) return
    setBusy(true)
    try {
      setChallenge(await transferChallenge(input()))
    } catch (err) {
      toast({ title: tr('wallet.transferform.transfert_impossible'), description: coreErrorMessage(err), variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  const confirm = async (code: string) => {
    if (!challenge) return
    setBusy(true)
    try {
      await confirmTransfer({ ...input(), challengeToken: challenge.challengeToken, code })
      toast({ title: tr('wallet.transferform.transfert_effectue'), description: tr('wallet.transferform.fcfa_envoyes', { toLocaleString: Number(amount).toLocaleString(appLocale()) }) })
      setChallenge(null); setAmount(''); setRecipientCode(''); setReference('')
      onDone()
    } catch (err) {
      toast({ title: tr('wallet.transferform.transfert_refuse'), description: coreErrorMessage(err), variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  if (challenge) {
    return (
      <ConfirmCodeStep
        challenge={challenge}
        busy={busy}
        summary={tr('wallet.transferform.envoi_resume', { amount: Number(amount).toLocaleString(appLocale()), code: recipientCode.trim().toUpperCase() })}
        onConfirm={confirm}
        onCancel={() => setChallenge(null)}
      />
    )
  }

  return (
    <div className="space-y-4">
      <div>
        <Label htmlFor="tf-code">{t('wallet.transferform.code_de_reception_du_destinataire')}</Label>
        <Input id="tf-code" className="font-mono uppercase" autoCapitalize="characters" value={recipientCode} onChange={(e) => setRecipientCode(e.target.value)} aria-invalid={!!errors.recipientCode} />
        <p className="mt-1 text-xs text-muted-foreground">{t('wallet.transferform.le_destinataire_le_genere_dans')}</p>
        {errors.recipientCode && <p className="mt-1 text-xs text-red-600">{errors.recipientCode}</p>}
      </div>
      <div>
        <Label htmlFor="tf-amount">{t('wallet.transferform.montant_fcfa')}</Label>
        <Input id="tf-amount" type="number" inputMode="numeric" min={1} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={!!errors.amount} />
        {errors.amount && <p className="mt-1 text-xs text-red-600">{errors.amount}</p>}
      </div>
      <div>
        <Label htmlFor="tf-ref">{t('wallet.transferform.motif_facultatif')}</Label>
        <Input id="tf-ref" value={reference} onChange={(e) => setReference(e.target.value)} />
      </div>
      <Button className="bg-primary text-white hover:bg-primary/90" onClick={start} disabled={busy}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : tr('wallet.transferform.recevoir_le_code_de_confirmation')}
      </Button>
    </div>
  )
}
