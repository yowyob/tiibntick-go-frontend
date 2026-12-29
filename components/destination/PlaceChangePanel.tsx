'use client'

import { Clock, History, MapPin, RefreshCw, Route } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { CoreFailure } from '@/components/destination/CoreFailure'
import { RelayDestinationPicker } from '@/components/client/RelayDestinationPicker'
import { PlaceFields } from '@/components/send/PlaceFields'
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { CheckRow } from '@/components/ui/field'
import { EmptyState, Notice, Skeleton } from '@/components/ui/layout'
import { ErrorState, Loading } from '@/components/ui/states'
import { Tag } from '@/components/ui/status'
import { useT } from '@/context/I18nContext'
import { useNow } from '@/hooks/useNow'
import { useToast } from '@/hooks/use-toast'
import { useQuery } from '@/lib/client/use-query'
import {
  isPastDeadline,
  isPlaceChangeOpen,
  minutesLeft,
  placeErrorKey,
  placeErrorNeedsRefresh,
  placeHasCoordinates,
  placeProblem,
  placeStatusKey,
  placeStatusTone,
  type NewPlace,
  type PlaceChange,
  type PlaceQuote,
} from '@/lib/placeChange'
import { emptyPlace, type PlaceDraft } from '@/lib/send/model'
import { cancelPlaceChange, listPlaceChanges, quotePlaceChange, requestPlaceChange } from '@/services/placeChangeService'

type Kind = 'address' | 'relay'

/** Un devis n'est valable que pour le lieu pour lequel il a été demandé : changer le lieu l'invalide. */
const targetKey = (target: NewPlace | null): string =>
  !target ? '' : target.type === 'relay' ? `relay:${target.relayId}` : `address:${target.place.street}|${target.place.city}|${target.place.latitude}|${target.place.longitude}`

/** Étiquette du lieu demandé dans une ligne d'historique. */
function Fee({ amount, currency }: { amount: number; currency: string }) {
  const t = useT()
  return <>{amount > 0 ? t('placechange.fee', { amount, currency }) : t('placechange.free')}</>
}

function QuoteView({ quote }: { quote: PlaceQuote }) {
  const t = useT()
  const after = quote.phase === 'AFTER_PICKUP'
  return (
    <div className="space-y-3 rounded-xl border border-line bg-panel p-4" data-testid="place-quote">
      <div className="flex flex-wrap items-center gap-2">
        <Tag tone={after ? 'warn' : 'ok'}>{t(`placechange.phase.${after ? 'after_pickup' : 'before_pickup'}`)}</Tag>
        {quote.place && <span className="flex items-center gap-1.5 text-[13px] text-ink"><MapPin size={13} aria-hidden />{quote.place}</span>}
      </div>
      <dl className="grid grid-cols-2 gap-3 text-[13px] sm:grid-cols-4">
        <div><dt className="text-faint">{t('placechange.quote.extra_km')}</dt><dd className="font-medium text-ink" data-testid="place-quote-km">{quote.extraKm != null ? t('placechange.quote.km', { km: quote.extraKm }) : t('placechange.quote.none')}</dd></div>
        <div><dt className="text-faint">{t('placechange.quote.road')}</dt><dd className="font-medium text-ink" data-testid="place-quote-road">{quote.roadFactor != null ? t('placechange.quote.road_value', { factor: quote.roadFactor }) : t('placechange.quote.none')}</dd></div>
        <div><dt className="text-faint">{t('placechange.quote.fee')}</dt><dd className="font-medium text-ink" data-testid="place-quote-fee"><Fee amount={quote.feeAmount} currency={quote.feeCurrency} /></dd></div>
        <div><dt className="text-faint">{t('placechange.quote.answer')}</dt><dd className="font-medium text-ink">{t('placechange.quote.minutes', { count: quote.answerMinutes })}</dd></div>
      </dl>
      {quote.breakdown && <p className="text-[12.5px] leading-relaxed text-mute" data-testid="place-quote-breakdown">{quote.breakdown}</p>}
      {after && quote.roadFactor != null && <p className="text-[12px] text-faint">{t('placechange.quote.road_hint')}</p>}
    </div>
  )
}

function HistoryLine({ change, now, cancelling, onCancel }: { change: PlaceChange; now: number; cancelling: boolean; onCancel?: (c: PlaceChange) => void }) {
  const t = useT()
  const late = isPastDeadline(change, now)
  return (
    <li className="space-y-1.5 rounded-lg border border-line bg-panel px-3 py-2.5 text-[13px]" data-testid="place-history-line" data-status={change.status ?? 'UNKNOWN'}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 break-words font-medium text-ink">{change.placeLabel || t('placechange.place_unknown')}</span>
        <Tag tone={late ? 'neutral' : placeStatusTone(change.status)}>{late ? t('placechange.status.expiring') : t(placeStatusKey(change.status))}</Tag>
      </div>
      <p className="text-mute">
        {change.requestedAt && <>{t('recipient.history.at', { when: change.requestedAt })} · </>}
        <Fee amount={change.feeAmount} currency={change.feeCurrency} />
        {change.extraKm != null && <> · {t('placechange.quote.km', { km: change.extraKm })}</>}
      </p>
      {isPlaceChangeOpen(change) && !late && change.expiresAt && (
        <p className="flex items-center gap-1.5 text-warn"><Clock size={13} aria-hidden />{t('placechange.left', { count: minutesLeft(change.expiresAt, now) })}</p>
      )}
      {isPlaceChangeOpen(change) && !late && onCancel && (
        <Button type="button" size="sm" variant="outline" onClick={() => onCancel(change)} loading={cancelling} data-testid="place-cancel-open">{t('placechange.cancel')}</Button>
      )}
    </li>
  )
}

/**
 * Changer le LIEU de livraison après l'élection d'un livreur : nouvelle adresse (avec coordonnées) ou point relais, devis
 * dynamique (kilomètres en plus, état de la route, frais, phrase du Core), demande au livreur, annulation tant qu'il n'a pas
 * répondu, historique. Le montant est celui du Core ; sans itinéraire il répond 503 et rien n'est deviné.
 */
export function PlaceChangePanel({ needId, courierElected = true, onChanged }: { needId: string; courierElected?: boolean; onChanged?: () => void }) {
  const t = useT()
  const { toast } = useToast()
  const now = useNow()
  // Sans livreur élu il n'y a rien à lire : l'écran l'explique sans interroger le Core.
  const history = useQuery(() => (courierElected ? listPlaceChanges(needId) : Promise.resolve([] as PlaceChange[])), [needId, courierElected])

  const [kind, setKind] = useState<Kind>('address')
  const [place, setPlace] = useState<PlaceDraft>(() => emptyPlace())
  const [relayId, setRelayId] = useState<string | undefined>(undefined)
  const [quote, setQuote] = useState<{ key: string; value: PlaceQuote } | null>(null)
  const [quoting, setQuoting] = useState(false)
  const [quoteFailure, setQuoteFailure] = useState<unknown>(undefined)
  const [accepted, setAccepted] = useState(false)
  const [sending, setSending] = useState(false)
  const [sendFailure, setSendFailure] = useState<unknown>(undefined)
  const [sentNote, setSentNote] = useState<{ minutes: number } | null>(null)
  const [toCancel, setToCancel] = useState<PlaceChange | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [cancelFailure, setCancelFailure] = useState<unknown>(undefined)
  const [attempted, setAttempted] = useState(false)
  const busyRef = useRef(false)

  const target: NewPlace | null = kind === 'relay' ? (relayId ? { type: 'relay', relayId } : null) : { type: 'address', place }
  const key = targetKey(target)
  const problem = placeProblem(target)
  const current = quote && quote.key === key ? quote.value : null

  // Un devis d'un autre lieu n'est plus valable : on l'oublie, ainsi que l'accord du supplément qui allait avec.
  useEffect(() => { if (quote && quote.key !== key) { setQuote(null); setAccepted(false) } }, [key, quote])

  const open = useMemo(() => history.data?.find(isPlaceChangeOpen) ?? null, [history.data])
  const openLive = open && !isPastDeadline(open, now) ? open : null

  const refreshAfterConflict = useCallback((e: unknown) => { if (placeErrorNeedsRefresh(e)) history.reload() }, [history])

  const ask = useCallback(async () => {
    if (busyRef.current) return
    setAttempted(true)
    if (placeProblem(target) || !target) return
    busyRef.current = true
    setQuoting(true)
    setQuoteFailure(undefined)
    setSendFailure(undefined)
    setSentNote(null)
    try {
      const value = await quotePlaceChange(needId, target)
      setQuote({ key: targetKey(target), value })
      setAccepted(false)
    } catch (e) {
      setQuoteFailure(e)
      refreshAfterConflict(e)
    } finally {
      busyRef.current = false
      setQuoting(false)
    }
  }, [target, needId, refreshAfterConflict])

  const send = useCallback(async () => {
    if (busyRef.current || !current || !target) return
    if (current.supplementRequired && !accepted) return
    busyRef.current = true
    setSending(true)
    setSendFailure(undefined)
    try {
      await requestPlaceChange(needId, target, current.supplementRequired && accepted)
      setSentNote({ minutes: current.answerMinutes })
      setQuote(null)
      setAccepted(false)
      toast({ title: t('placechange.sent_title') })
      history.reload()
      onChanged?.()
    } catch (e) {
      // Pas de rejeu : le lieu saisi et le devis restent à l'écran. Un frais devenu exigible ou une demande déjà ouverte se relisent.
      setSendFailure(e)
      refreshAfterConflict(e)
    } finally {
      busyRef.current = false
      setSending(false)
    }
  }, [current, target, accepted, needId, toast, t, history, onChanged, refreshAfterConflict])

  const confirmCancel = useCallback(async () => {
    if (!toCancel || cancelling) return
    setCancelling(true)
    setCancelFailure(undefined)
    try {
      await cancelPlaceChange(toCancel.id)
      setToCancel(null)
      toast({ title: t('placechange.cancelled_title') })
      history.reload()
      onChanged?.()
    } catch (e) {
      setCancelFailure(e)
      refreshAfterConflict(e)
    } finally {
      setCancelling(false)
    }
  }, [toCancel, cancelling, toast, t, history, onChanged, refreshAfterConflict])

  if (!courierElected) {
    return (
      <div data-testid="place-no-courier">
        <EmptyState icon={<Route size={20} />} title={t('placechange.no_courier_title')}>{t('placechange.no_courier_text')}</EmptyState>
      </div>
    )
  }

  const problemKey = attempted && problem ? `placechange.problem.${problem}` : null

  return (
    <div className="space-y-5" data-testid="place-change-panel">
      <p className="text-[13px] leading-relaxed text-mute">{t('placechange.intro')}</p>

      {openLive && (
        <Notice tone="warn" title={t('placechange.pending_title')}>
          <span data-testid="place-pending">{t('placechange.pending_text', { place: openLive.placeLabel || t('placechange.place_unknown'), count: minutesLeft(openLive.expiresAt, now) })}</span>
        </Notice>
      )}

      {!openLive && (
        <fieldset className="space-y-4" disabled={sending}>
          <legend className="sr-only">{t('placechange.new_place')}</legend>
          <div role="radiogroup" aria-label={t('placechange.new_place')} className="flex flex-wrap gap-2">
            {(['address', 'relay'] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                data-testid={`place-kind-${k}`}
                onClick={() => setKind(k)}
                className={kind === k ? 'rounded-full border border-accent bg-accent-soft px-3 py-1 text-[13px] font-semibold text-accent-strong' : 'rounded-full border border-line bg-panel px-3 py-1 text-[13px] text-ink hover:border-accent/50'}
              >
                {t(`placechange.kind.${k}`)}
              </button>
            ))}
          </div>

          {kind === 'address' ? (
            <div className="space-y-2">
              <PlaceFields place={place} onChange={setPlace} errors={attempted && problem === 'street_required' ? { 'new.street': 'required' } : {}} prefix="new" />
              <p className={placeHasCoordinates(place) ? 'flex items-center gap-1.5 text-[12.5px] text-ok' : 'text-[12.5px] text-mute'} data-testid="place-coordinates-state">
                {placeHasCoordinates(place) ? <><MapPin size={13} aria-hidden />{t('placechange.coords_ok', { lat: (place.latitude as number).toFixed(5), lon: (place.longitude as number).toFixed(5) })}</> : t('placechange.coords_needed')}
              </p>
            </div>
          ) : (
            <RelayDestinationPicker value={relayId} onChange={(id) => setRelayId(id)} />
          )}

          {problemKey && <p role="alert" className="text-[12.5px] text-bad" data-testid="place-problem">{t(problemKey)}</p>}

          {quoteFailure !== undefined && (
            <CoreFailure error={quoteFailure} messageKey={placeErrorKey(quoteFailure)} onRetry={() => void ask()} retrying={quoting} testId="place-quote-failure" />
          )}

          <Button type="button" variant="outline" onClick={() => void ask()} loading={quoting} data-testid="place-quote-ask">{t(current ? 'placechange.requote' : 'placechange.quote_ask')}</Button>

          {current && (
            <div className="space-y-3">
              <QuoteView quote={current} />
              {current.supplementRequired && (
                <CheckRow checked={accepted} onChange={setAccepted} hint={t('placechange.accept_hint')}>
                  <span data-testid="place-accept-fee">{t('placechange.accept', { amount: current.feeAmount, currency: current.feeCurrency })}</span>
                </CheckRow>
              )}
              {sendFailure !== undefined && <CoreFailure error={sendFailure} messageKey={placeErrorKey(sendFailure)} testId="place-send-failure" />}
              <div className="flex justify-end">
                <Button type="button" onClick={() => void send()} loading={sending} disabled={current.supplementRequired && !accepted} data-testid="place-send">{t('placechange.send')}</Button>
              </div>
            </div>
          )}
        </fieldset>
      )}

      {sentNote && (
        <Notice tone="ok" title={t('placechange.sent_title')}>{t('placechange.sent_text', { count: sentNote.minutes })}</Notice>
      )}

      <section aria-labelledby="place-history-title" className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 id="place-history-title" className="flex items-center gap-2 text-[14px] font-semibold text-ink"><History size={15} aria-hidden />{t('placechange.history.title')}</h3>
          <Button type="button" size="sm" variant="ghost" onClick={history.reload} disabled={history.revalidating} aria-label={t('admin.actualiser')}>
            <RefreshCw className={history.revalidating ? 'animate-spin' : ''} />
          </Button>
        </div>
        {history.data === undefined && history.error === undefined && <Loading className="space-y-2"><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /></Loading>}
        {history.data === undefined && history.error !== undefined && <ErrorState error={history.error} onRetry={history.reload} retrying={history.loading} />}
        {history.data && history.data.length === 0 && <EmptyState className="py-6" title={t('placechange.history.empty_title')}>{t('placechange.history.empty_text')}</EmptyState>}
        {history.data && history.data.length > 0 && (
          <ul className="space-y-2" data-testid="place-history">
            {history.data.map((c) => <HistoryLine key={c.id} change={c} now={now} cancelling={cancelling && toCancel?.id === c.id} onCancel={(x) => { setToCancel(x); setCancelFailure(undefined) }} />)}
          </ul>
        )}
      </section>

      <AlertDialog open={!!toCancel} onOpenChange={(o) => { if (!o && !cancelling) { setToCancel(null); setCancelFailure(undefined) } }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('placechange.cancel_title')}</AlertDialogTitle>
            <AlertDialogDescription>{t('placechange.cancel_text', { place: toCancel?.placeLabel || t('placechange.place_unknown') })}</AlertDialogDescription>
          </AlertDialogHeader>
          {cancelFailure !== undefined && <CoreFailure error={cancelFailure} messageKey={placeErrorKey(cancelFailure)} testId="place-cancel-failure" />}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelling}>{t('placechange.cancel_keep')}</AlertDialogCancel>
            <Button type="button" variant="destructive" loading={cancelling} onClick={() => void confirmCancel()} data-testid="place-cancel-confirm">{t('placechange.cancel_confirm')}</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
