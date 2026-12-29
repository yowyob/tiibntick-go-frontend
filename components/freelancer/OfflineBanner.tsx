'use client'

import { useT } from '@/context/I18nContext'
import { CloudOff, KeyRound, Loader2, RefreshCw, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { pendingLabel } from '@/lib/offlineQueue'
import type { OfflineState } from '@/components/freelancer/useOfflineQueue'

/** Bandeau : hors-ligne, actions en attente d'envoi, ou actions bloquées à abandonner. */
export function OfflineBanner({ state }: { state: OfflineState }) {
  const tr = useT()
  const t = useT()
  const { online, pending, stuck, flushing, locked, expiring } = state
  const waiting = pending - stuck
  if (online && pending === 0 && !locked && !expiring) return null

  return (
    <div
      role="status"
      data-testid="offline-banner"
      className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900"
    >
      {online ? <RefreshCw className={`h-4 w-4 ${flushing ? 'animate-spin' : ''}`} /> : <CloudOff className="h-4 w-4" />}
      <span className="flex-1">
        {!online && tr('freelancer.offlinebanner.vous_etes_hors_ligne')}
        {waiting > 0 ? `${pendingLabel(waiting)}.` : !online ? tr('freelancer.offlinebanner.vos_actions_seront_gardees_sur') : ''}
        {locked && <span className="ml-1 font-semibold">{t('freelancer.proofvault.banner_locked')}</span>}
        {expiring && (
          <span className="ml-1 inline-flex items-center gap-1 font-semibold text-red-700">
            <TriangleAlert className="h-3.5 w-3.5" />{t('freelancer.proofvault.banner_expiring', { count: expiring.count, hours: expiring.hoursLeft })}
          </span>
        )}
        {stuck > 0 && (
          <span className="ml-1 inline-flex items-center gap-1 font-semibold text-red-700">
            <TriangleAlert className="h-3.5 w-3.5" />{t('freelancer.offlinebanner.action_s_refusee_s_par', { stuck })}
          </span>
        )}
      </span>
      {locked && (
        <Button size="sm" variant="outline" onClick={() => void state.unlock()}>
          <KeyRound className="h-4 w-4" />{t('freelancer.proofvault.unlock')}
        </Button>
      )}
      {online && waiting > 0 && !locked && (
        <Button size="sm" variant="outline" disabled={flushing} onClick={() => void state.flushNow()}>
          {flushing ? <Loader2 className="h-4 w-4 animate-spin" /> : tr('freelancer.offlinebanner.envoyer_maintenant')}
        </Button>
      )}
      {stuck > 0 && (
        <Button size="sm" variant="outline" className="border-red-300 text-red-700" onClick={() => void state.discardStuck()}>
          {t('freelancer.offlinebanner.abandonner')}
        </Button>
      )}
    </div>
  )
}
