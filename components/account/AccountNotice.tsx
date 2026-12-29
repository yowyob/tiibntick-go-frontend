'use client'

import { AlertTriangle, ShieldAlert, X } from 'lucide-react'
import { useState } from 'react'

import { acceptTerms } from '@/services/accountService'

import { SupportMessageDialog } from '@/components/account/SupportMessageDialog'
import { Button } from '@/components/ui/button'
import { useAccount } from '@/context/AccountContext'
import { useT } from '@/context/I18nContext'
import { isSanctioned } from '@/lib/account'
import { cn } from '@/lib/utils'

/**
 * Dit à la personne, en tête de page, pourquoi elle ne peut pas agir : compte restreint, suspendu ou banni (avec le motif et
 * la date de fin), ou identité à faire vérifier. Un compte sanctionné reste connecté : il lit, et peut écrire au support.
 */
export function AccountNotice({ onVerifyIdentity }: { onVerifyIdentity?: () => void }) {
  const t = useT()
  const { account, stale, refusal, dismissRefusal, refresh } = useAccount()
  const [supportOpen, setSupportOpen] = useState(false)
  const [accepting, setAccepting] = useState(false)
  const [termsError, setTermsError] = useState(false)

  const sanctioned = isSanctioned(account)
  const identityRefusal = refusal?.kind === 'IDENTITY' ? refusal : null
  const termsRefusal = refusal?.kind === 'TERMS' ? refusal : null
  if (!sanctioned && !identityRefusal && !termsRefusal) return null

  const accept = async () => {
    if (!termsRefusal?.termsVersion || accepting) return
    setAccepting(true)
    setTermsError(false)
    try {
      await acceptTerms(termsRefusal.termsVersion)
      dismissRefusal()
      await refresh()
    } catch {
      setTermsError(true)
    } finally {
      setAccepting(false)
    }
  }

  if (sanctioned && account) {
    const blocked = account.status === 'SUSPENDED' || account.status === 'BANNED'
    const title =
      account.status === 'BANNED' ? t('account.banner.banned')
      : account.status === 'SUSPENDED' ? t('account.banner.suspended', { until: account.statusUntil })
      : t('account.banner.restricted')
    return (
      <>
        <div role="alert" className={cn('flex items-start gap-3 rounded-xl border p-4 text-sm', blocked ? 'border-bad/25 bg-bad/5 text-ink' : 'border-warn/30 bg-warn/5 text-ink')}>
          <ShieldAlert className={cn('mt-0.5 h-5 w-5 shrink-0', blocked ? 'text-bad' : 'text-warn')} aria-hidden />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-semibold">{title}</p>
            {account.statusReason && <p>{t('account.banner.reason', { reason: account.statusReason })}</p>}
            <p className="text-mute">{blocked ? t('account.banner.blocked_help') : t('account.banner.restricted_help')}</p>
            {stale && account.fetchedAt && <p className="text-[12.5px] text-mute">{t('account.banner.stale', { at: account.fetchedAt })}</p>}
            <div className="pt-1">
              <Button size="sm" variant="outline" onClick={() => setSupportOpen(true)}>{t('account.support.open')}</Button>
            </div>
          </div>
        </div>
        <SupportMessageDialog open={supportOpen} onOpenChange={setSupportOpen} />
      </>
    )
  }

  if (!sanctioned && termsRefusal) {
    return (
      <div role="alert" className="flex items-start gap-3 rounded-xl border border-warn/30 bg-warn/5 p-4 text-sm text-ink">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warn" aria-hidden />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-semibold">{t('account.terms_required.title')}</p>
          <p className="text-mute">
            {termsRefusal.termsVersion ? t('account.terms_required.body', { version: termsRefusal.termsVersion }) : t('account.terms_required.body_unknown')}
          </p>
          {termsError && <p role="status" className="text-bad">{t('account.terms_required.error')}</p>}
          {termsRefusal.termsVersion && (
            <div className="pt-1">
              <Button size="sm" disabled={accepting} onClick={accept}>{t('account.terms_required.action')}</Button>
            </div>
          )}
        </div>
        <button type="button" aria-label={t('account.close')} className="rounded p-1 text-mute hover:bg-sunken hover:text-ink" onClick={dismissRefusal}>
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
    )
  }

  const scope = identityRefusal?.scope === 'WITHDRAWAL' ? 'withdrawal' : identityRefusal?.scope === 'RELAY_OPS' ? 'relay_ops' : identityRefusal?.scope === 'DELIVERY' ? 'delivery' : identityRefusal?.scope === 'DECLARED_VALUE' ? 'declared_value' : 'default'
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl border border-warn/30 bg-warn/5 p-4 text-sm text-ink">
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warn" aria-hidden />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="font-semibold">{t('account.identity_required.title')}</p>
        <p className="text-mute">{t(`account.identity_required.body_${scope}`)}</p>
        {onVerifyIdentity && (
          <div className="pt-1">
            <Button size="sm" onClick={onVerifyIdentity}>{t('account.identity_required.action')}</Button>
          </div>
        )}
      </div>
      <button type="button" aria-label={t('account.close')} className="rounded p-1 text-mute hover:bg-sunken hover:text-ink" onClick={dismissRefusal}>
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  )
}
