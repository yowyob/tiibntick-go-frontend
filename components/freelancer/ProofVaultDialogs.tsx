'use client'

import { useEffect, useRef, useState } from 'react'
import { KeyRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/context/AuthContext'
import { useT } from '@/context/I18nContext'
import { CODE_PATTERN } from '@/lib/proofVault'
import { registerVaultPrompter, type VaultPromptMode } from '@/lib/proofVaultUi'
import { registerLogoutGuard } from '@/lib/logoutGuard'
import { offlineFor, protectLegacyProofs, resetVault, vaultFor } from '@/lib/offlineRuntime'

type CodeRequest = { mode: VaultPromptMode; resolve: (ok: boolean) => void }
type LogoutRequest = { count: number; resolve: (ok: boolean) => void }

/**
 * Deux fenêtres montées une fois pour toute l'application (D-256) :
 *  - le code d'appareil qui protège les preuves hors ligne (choisi à la première preuve gardée, redemandé après chaque
 *    redémarrage) ;
 *  - l'avertissement de déconnexion quand des preuves ne sont pas encore parties.
 */
export default function ProofVaultDialogs() {
  const { user } = useAuth()
  const t = useT()
  const userId = user?.id
  const [code, setCode] = useState<CodeRequest | null>(null)
  const [logout, setLogout] = useState<LogoutRequest | null>(null)
  const userRef = useRef(userId)
  userRef.current = userId

  useEffect(() => {
    registerVaultPrompter((mode) => new Promise<boolean>((resolve) => setCode({ mode, resolve })))
    registerLogoutGuard(async () => {
      const id = userRef.current
      if (!id) return true
      const count = await offlineFor(id).proofCount()
      if (count === 0) return true
      return new Promise<boolean>((resolve) => setLogout({ count, resolve }))
    })
    return () => { registerVaultPrompter(null); registerLogoutGuard(null) }
  }, [])

  const closeCode = (ok: boolean) => { code?.resolve(ok); setCode(null) }
  const closeLogout = (ok: boolean) => { logout?.resolve(ok); setLogout(null) }

  return (
    <>
      {code && userId && <CodeDialog key={code.mode} userId={userId} mode={code.mode} onDone={closeCode} />}
      <AlertDialog open={!!logout} onOpenChange={(open) => { if (!open) closeLogout(false) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('freelancer.proofvault.logout_title')}</AlertDialogTitle>
            <AlertDialogDescription>{t('freelancer.proofvault.logout_text', { count: logout?.count ?? 0 })}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('freelancer.proofvault.logout_wait')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => closeLogout(true)}>{t('freelancer.proofvault.logout_anyway')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function CodeDialog({ userId, mode, onDone }: { userId: string; mode: VaultPromptMode; onDone: (ok: boolean) => void }) {
  const t = useT()
  const [code, setCode] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [forgot, setForgot] = useState(false)
  const [lostCount, setLostCount] = useState(0)
  const setup = mode === 'setup'

  useEffect(() => {
    if (!forgot) return
    void offlineFor(userId).proofCount().then(setLostCount)
  }, [forgot, userId])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const vault = vaultFor(userId)
    if (!vault) return onDone(false)
    setError(null)
    if (!CODE_PATTERN.test(code)) return setError(t('freelancer.proofvault.err_format'))
    if (setup && code !== confirm) return setError(t('freelancer.proofvault.err_mismatch'))
    setBusy(true)
    try {
      if (setup) {
        await vault.setup(code)
      } else if (!(await vault.unlock(code))) {
        setError(t('freelancer.proofvault.err_wrong'))
        return
      }
      await protectLegacyProofs(userId)
      onDone(true)
    } catch {
      setError(t('freelancer.proofvault.err_unexpected'))
    } finally {
      setBusy(false)
    }
  }

  async function reset() {
    setBusy(true)
    try {
      await resetVault(userId)
      setForgot(false)
      setCode('')
      onDone(false) // la demande en cours n'a plus de sens : l'action sera refaite avec un nouveau code
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onDone(false) }}>
      <DialogContent className="max-w-sm">
        <DialogTitle className="flex items-center gap-2"><KeyRound className="h-4 w-4" />{t(setup ? 'freelancer.proofvault.title_setup' : 'freelancer.proofvault.title_unlock')}</DialogTitle>
        <DialogDescription>{t(setup ? 'freelancer.proofvault.desc_setup' : 'freelancer.proofvault.desc_unlock')}</DialogDescription>
        {forgot ? (
          <div className="space-y-3" role="alertdialog">
            <p className="text-sm text-bad">{t('freelancer.proofvault.forgot_warning', { count: lostCount })}</p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" disabled={busy} onClick={() => setForgot(false)}>{t('freelancer.proofvault.forgot_cancel')}</Button>
              <Button type="button" variant="destructive" disabled={busy} onClick={() => void reset()}>{t('freelancer.proofvault.forgot_confirm')}</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <label className="block text-sm">
              <span className="mb-1 block font-medium">{t('freelancer.proofvault.code_label')}</span>
              <Input autoFocus type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={code} aria-invalid={!!error}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="••••" />
              <span className="mt-1 block text-xs text-mute">{t('freelancer.proofvault.code_hint')}</span>
            </label>
            {setup && (
              <label className="block text-sm">
                <span className="mb-1 block font-medium">{t('freelancer.proofvault.confirm_label')}</span>
                <Input type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={confirm} onChange={(e) => setConfirm(e.target.value.replace(/\D/g, ''))} placeholder="••••" />
              </label>
            )}
            {error && <p role="alert" className="text-sm text-bad">{error}</p>}
            <div className="flex items-center justify-between gap-2">
              {!setup ? <button type="button" className="text-xs text-mute underline" onClick={() => setForgot(true)}>{t('freelancer.proofvault.forgot')}</button> : <span />}
              <div className="flex gap-2">
                <Button type="button" variant="outline" disabled={busy} onClick={() => onDone(false)}>{t('freelancer.proofvault.cancel')}</Button>
                <Button type="submit" disabled={busy}>{t(setup ? 'freelancer.proofvault.submit_setup' : 'freelancer.proofvault.submit_unlock')}</Button>
              </div>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
