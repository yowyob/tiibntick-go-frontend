'use client'

import { Clock, MapPin, MapPinned, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import { CoreFailure } from '@/components/destination/CoreFailure'
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/layout'
import { ErrorState, Outcome, SkeletonCards, StaleNotice } from '@/components/ui/states'
import { Tag } from '@/components/ui/status'
import { useT } from '@/context/I18nContext'
import { useNow } from '@/hooks/useNow'
import { useQuery } from '@/lib/client/use-query'
import { onNewNotifications } from '@/lib/inboxEvents'
import { isPastDeadline, minutesLeft, placeErrorKey, placeErrorNeedsRefresh, type PlaceChange } from '@/lib/placeChange'
import { cn } from '@/lib/utils'
import { listPendingPlaceChanges, respondPlaceChange } from '@/services/placeChangeService'

type Answer = { change: PlaceChange; accept: boolean }

function Card({ change, now, onAnswer }: { change: PlaceChange; now: number; onAnswer: (c: PlaceChange, accept: boolean) => void }) {
  const t = useT()
  const late = isPastDeadline(change, now)
  const after = change.phase === 'AFTER_PICKUP'
  const left = minutesLeft(change.expiresAt, now)
  return (
    <li className={cn('space-y-3 rounded-xl border border-line bg-panel p-4 sm:p-5', late && 'bg-panel/60')} data-testid="place-request" data-request-id={change.id}>
      <div className="flex items-start justify-between gap-3">
        <h3 className="flex min-w-0 items-start gap-2 break-words text-[15px] font-semibold leading-snug text-ink"><MapPin size={16} className="mt-0.5 shrink-0 text-faint" aria-hidden />{change.placeLabel || t('placechange.place_unknown')}</h3>
        <Tag tone={after ? 'warn' : 'ok'} className="shrink-0">{t(`placechange.phase.${after ? 'after_pickup' : 'before_pickup'}`)}</Tag>
      </div>

      <dl className="grid grid-cols-2 gap-3 text-[13px] sm:grid-cols-3">
        <div><dt className="text-faint">{t('placechange.courier.supplement')}</dt><dd className="font-medium text-ink" data-testid="place-request-fee">{change.feeAmount > 0 ? t('placechange.fee', { amount: change.feeAmount, currency: change.feeCurrency }) : t('placechange.free')}</dd></div>
        {change.extraKm != null && <div><dt className="text-faint">{t('placechange.quote.extra_km')}</dt><dd className="font-medium text-ink">{t('placechange.quote.km', { km: change.extraKm })}</dd></div>}
        {change.roadFactor != null && <div><dt className="text-faint">{t('placechange.quote.road')}</dt><dd className="font-medium text-ink">{t('placechange.quote.road_value', { factor: change.roadFactor })}</dd></div>}
      </dl>
      {change.breakdown && <p className="text-[12.5px] leading-relaxed text-mute">{change.breakdown}</p>}

      <p className={cn('flex items-center gap-1.5 text-[13px]', late ? 'text-bad' : left <= 5 ? 'text-warn' : 'text-mute')} data-testid="place-request-left">
        <Clock size={14} aria-hidden />{late ? t('placechange.courier.late') : t('placechange.courier.left', { count: left })}
      </p>

      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={() => onAnswer(change, true)} disabled={late} data-testid="place-request-accept">{t('placechange.courier.accept')}</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => onAnswer(change, false)} disabled={late} data-testid="place-request-refuse">{t('placechange.courier.refuse')}</Button>
      </div>
    </li>
  )
}

/**
 * Boîte du livreur : les demandes de changement de lieu en attente de sa réponse. Chaque demande montre le nouveau lieu, le
 * supplément gelé par le Core et le délai qui reste ; accepter ou refuser demande une confirmation, avec un bouton occupé et
 * l'erreur dans la fenêtre (jamais rejouée toute seule). Une demande close entre-temps (409) se retire de la liste.
 */
export function PlaceChangeInbox() {
  const t = useT()
  const now = useNow()
  const query = useQuery(() => listPendingPlaceChanges(), [])
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<unknown>(undefined)
  const [outcome, setOutcome] = useState<{ accepted: boolean; place: string } | null>(null)
  const { reload } = query

  // Une demande arrive par une notification du Core (`notify.destination.change.requested`) : la boîte se relit.
  useEffect(() => onNewNotifications(() => reload()), [reload])

  const confirm = useCallback(async () => {
    if (!answer || busy) return
    setBusy(true)
    setFailure(undefined)
    try {
      await respondPlaceChange(answer.change.id, answer.accept)
      setOutcome({ accepted: answer.accept, place: answer.change.placeLabel })
      setAnswer(null)
      reload()
    } catch (e) {
      // La fenêtre reste ouverte avec le refus ; une demande déjà close se retire de la liste derrière.
      setFailure(e)
      if (placeErrorNeedsRefresh(e)) reload()
    } finally {
      setBusy(false)
    }
  }, [answer, busy, reload])

  if (query.data === undefined) {
    if (query.error !== undefined) return <ErrorState error={query.error} onRetry={reload} retrying={query.loading} />
    return <SkeletonCards count={2} />
  }

  return (
    <div className="space-y-4" data-testid="place-inbox">
      <div className="flex justify-end">
        <Button type="button" variant="outline" size="sm" onClick={reload} disabled={query.revalidating} data-testid="place-inbox-refresh">
          <RefreshCw className={cn('h-4 w-4', query.revalidating && 'animate-spin')} aria-hidden />{t('admin.actualiser')}
        </Button>
      </div>

      {query.error !== undefined && <StaleNotice error={query.error} onRetry={reload} retrying={query.revalidating} />}
      {outcome && (
        <Outcome title={t(outcome.accepted ? 'placechange.courier.accepted_title' : 'placechange.courier.refused_title')} onClose={() => setOutcome(null)}>
          {t(outcome.accepted ? 'placechange.courier.accepted_text' : 'placechange.courier.refused_text', { place: outcome.place || t('placechange.place_unknown') })}
        </Outcome>
      )}

      {query.data.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-panel">
          <EmptyState icon={<MapPinned size={20} />} title={t('placechange.courier.empty_title')}>{t('placechange.courier.empty_text')}</EmptyState>
        </div>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2" aria-label={t('placechange.courier.list_label')}>
          {query.data.map((c) => <Card key={c.id} change={c} now={now} onAnswer={(change, accept) => { setAnswer({ change, accept }); setFailure(undefined) }} />)}
        </ul>
      )}

      <AlertDialog open={!!answer} onOpenChange={(o) => { if (!o && !busy) { setAnswer(null); setFailure(undefined) } }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t(answer?.accept ? 'placechange.courier.confirm_accept_title' : 'placechange.courier.confirm_refuse_title')}</AlertDialogTitle>
            <AlertDialogDescription>
              {answer?.accept
                ? t(answer.change.feeAmount > 0 ? 'placechange.courier.confirm_accept_text_fee' : 'placechange.courier.confirm_accept_text', { place: answer.change.placeLabel || t('placechange.place_unknown'), amount: answer.change.feeAmount, currency: answer.change.feeCurrency })
                : t('placechange.courier.confirm_refuse_text', { place: answer?.change.placeLabel || t('placechange.place_unknown') })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {failure !== undefined && <CoreFailure error={failure} messageKey={placeErrorKey(failure)} testId="place-answer-failure" />}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>{t('admin.annuler')}</AlertDialogCancel>
            <Button type="button" variant={answer?.accept ? 'default' : 'destructive'} loading={busy} onClick={() => void confirm()} data-testid="place-answer-confirm">
              {t(answer?.accept ? 'placechange.courier.accept' : 'placechange.courier.refuse')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
