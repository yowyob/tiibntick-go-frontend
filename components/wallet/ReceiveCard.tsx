'use client'

import { useT } from '@/context/I18nContext'
import { useState } from 'react'
import { Copy, Loader2, QrCode } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useToast } from '@/hooks/use-toast'
import { coreErrorMessage } from '@/services/deliveryLifecycle'
import { generateReceiveCode, type ReceiveCode } from '@/services/walletService'
import { appLocale } from '@/lib/formatDate'

/** Recevoir de l'argent : on génère un code temporaire à communiquer à la personne qui vous envoie des fonds. */
export function ReceiveCard() {
  const tr = useT()
  const t = useT()
  const { toast } = useToast()
  const [code, setCode] = useState<ReceiveCode | null>(null)
  const [busy, setBusy] = useState(false)

  const generate = async () => {
    setBusy(true)
    try {
      setCode(await generateReceiveCode())
    } catch (e) {
      toast({ title: tr('wallet.receivecard.code_indisponible'), description: coreErrorMessage(e), variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  const copy = async () => {
    if (!code) return
    try {
      await navigator.clipboard.writeText(code.code)
      toast({ title: tr('wallet.receivecard.code_copie') })
    } catch {
      toast({ title: tr('wallet.receivecard.copie_impossible'), description: tr('wallet.receivecard.recopiez_le_code_a_la'), variant: 'destructive' })
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {t('wallet.receivecard.pour_recevoir_de_l_argent')}
      </p>
      {code && (
        <div className="flex items-center justify-between rounded-lg border border-accent/40 bg-accent-soft p-4">
          <div>
            <p className="font-mono text-3xl font-black tracking-widest">{code.code}</p>
            {code.expiresAt && <p className="text-xs text-muted-foreground">{t('payment.driverpaymentaction.valable_jusqu_a')} {new Date(code.expiresAt).toLocaleString(appLocale())}</p>}
          </div>
          <Button variant="outline" size="icon" onClick={copy} aria-label={t('wallet.receivecard.copier_le_code')}><Copy className="h-4 w-4" /></Button>
        </div>
      )}
      <Button className="bg-primary text-white hover:bg-primary/90" onClick={generate} disabled={busy}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <><QrCode className="mr-2 h-4 w-4" />{code ? tr('wallet.receivecard.generer_un_nouveau_code') : tr('wallet.receivecard.generer_un_code_de_reception')}</>}
      </Button>
    </div>
  )
}
