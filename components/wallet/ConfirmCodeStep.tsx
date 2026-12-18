'use client'

import { useT } from '@/context/I18nContext'
import { useEffect, useState } from 'react'
import { Loader2, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { Challenge } from '@/services/walletService'

/**
 * 2ᵉ étape commune aux opérations d'argent (transfert, retrait) : le Kernel a envoyé un code de confirmation,
 * l'utilisateur le saisit avant l'expiration du défi.
 */
export function ConfirmCodeStep({
  challenge,
  summary,
  busy,
  onConfirm,
  onCancel,
}: {
  challenge: Challenge
  /** Rappel de ce qui va être exécuté, pour confirmer en connaissance de cause. */
  summary: string
  busy: boolean
  onConfirm: (code: string) => void
  onCancel: () => void
}) {
  const tr = useT()
  const [code, setCode] = useState('')
  const [left, setLeft] = useState<number | null>(challenge.expiresInSeconds ?? null)

  useEffect(() => {
    if (left === null) return
    if (left <= 0) return
    const t = window.setTimeout(() => setLeft((s) => (s === null ? s : s - 1)), 1000)
    return () => window.clearTimeout(t)
  }, [left])

  const expired = left !== null && left <= 0
  const mm = left !== null && left > 0 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : null

  return (
    <div className="space-y-4 rounded-lg border border-accent/40 bg-accent-soft p-4">
      <div className="flex items-start gap-3">
        <ShieldCheck className="mt-0.5 h-5 w-5 text-accent-strong" />
        <div className="text-sm">
          <p className="font-semibold">{tr('wallet.confirmcodestep.confirmez_avec_le_code_recu')}</p>
          <p className="text-muted-foreground">{summary}</p>
          <p className="mt-1 text-muted-foreground">
            {tr('wallet.confirmcodestep.un_code_de_confirmation_vient')}{challenge.codePreview ? ` (${challenge.codePreview})` : ''}.
          </p>
        </div>
      </div>
      {expired ? (
        <div className="space-y-2">
          <p className="text-sm font-medium text-red-600">{tr('wallet.confirmcodestep.le_code_a_expire_recommencez')}</p>
          <Button variant="outline" onClick={onCancel}>{tr('wallet.confirmcodestep.recommencer')}</Button>
        </div>
      ) : (
        <div className="space-y-3">
          <div>
            <Label htmlFor="confirm-code">{tr('wallet.confirmcodestep.code_de_confirmation')}{mm ? ` · valable encore ${mm}` : ''}</Label>
            <Input
              id="confirm-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\s/g, ''))}
              placeholder={tr('wallet.confirmcodestep.ex_123456')}
            />
          </div>
          <div className="flex gap-2">
            <Button
              className="bg-primary text-white hover:bg-primary/90"
              disabled={busy || code.length < 4}
              onClick={() => onConfirm(code)}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : tr('admin.confirmer')}
            </Button>
            <Button variant="ghost" disabled={busy} onClick={onCancel}>{tr('admin.annuler')}</Button>
          </div>
        </div>
      )}
    </div>
  )
}
