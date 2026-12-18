'use client'

import { useT } from '@/context/I18nContext'
import React, { useEffect, useState } from 'react'
import { ShieldCheck, ArrowLeft } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import type { MfaChallenge } from '@/lib/auth-mapper'

type Props = {
  challenge: MfaChallenge
  isLoading: boolean
  error: string | null
  onSubmit: (code: string) => void
  onBack: () => void
}

const CHANNEL_LABEL: Record<string, string> = {
  EMAIL: 'par email',
  SMS: 'par SMS',
}

/**
 * Écran de saisie du code MFA. Affiché uniquement quand le Kernel répond
 * `CONFIRM_MFA` à select-context (voir parseSelectOutcome) — jamais par défaut.
 */
export function MfaCodeForm({ challenge, isLoading, error, onSubmit, onBack }: Props) {
  const tr = useT()
  const [code, setCode] = useState('')
  const [remaining, setRemaining] = useState<number | null>(
    challenge.expiresInSeconds ?? null,
  )

  useEffect(() => {
    if (remaining === null || remaining <= 0) return
    const t = setTimeout(() => setRemaining((r) => (r === null ? r : r - 1)), 1000)
    return () => clearTimeout(t)
  }, [remaining])

  const expired = remaining !== null && remaining <= 0
  const channel = challenge.channel ? CHANNEL_LABEL[challenge.channel] ?? 'par ' + challenge.channel.toLowerCase() : ''
  const mmss =
    remaining !== null
      ? `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`
      : null

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = code.replace(/\s+/g, '')
    if (clean.length >= 4 && !expired) onSubmit(clean)
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      {error && (
        <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm rounded-lg">
          {error}
        </div>
      )}

      <div className="flex items-start gap-3 rounded-xl bg-primary/10 p-4">
        <ShieldCheck className="w-5 h-5 text-primary mt-0.5 flex-shrink-0" />
        <p className="text-sm text-foreground/90">
          {tr('auth.mfacodeform.un_code_de_verification_vous', { channel })}
        </p>
      </div>

      <div className="space-y-2">
        <Label className="text-foreground/90 text-sm font-medium">{tr('auth.mfacodeform.code_de_verification')}</Label>
        <Input
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="123456"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          maxLength={10}
          required
          className="h-12 rounded-xl border-border text-center text-xl tracking-[0.4em] font-semibold"
        />
        {challenge.codePreview && (
          <p className="text-xs text-muted-foreground">{tr('auth.mfacodeform.code_mode_dev', { codePreview: challenge.codePreview })}</p>
        )}
        {mmss && (
          <p className={`text-xs ${expired ? 'text-red-600' : 'text-muted-foreground'}`}>
            {expired ? tr('auth.mfacodeform.code_expire_revenez_en_arriere') : tr('auth.mfacodeform.expire_dans', { mmss })}
          </p>
        )}
      </div>

      <div className="flex gap-2 pt-1">
        <Button
          type="button"
          variant="outline"
          onClick={onBack}
          disabled={isLoading}
          className="flex-1 h-12 rounded-xl border-border"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          {tr('connexion.retour')}
        </Button>
        <Button
          type="submit"
          disabled={isLoading || expired || code.replace(/\s+/g, '').length < 4}
          className="flex-[1.4] bg-primary hover:bg-orange-700 text-white h-12 rounded-xl font-semibold"
        >
          {isLoading ? tr('auth.mfacodeform.verification') : tr('expedition.signaturestep.valider')}
        </Button>
      </div>
    </form>
  )
}
