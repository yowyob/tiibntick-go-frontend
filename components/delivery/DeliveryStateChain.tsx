'use client'

import { Link2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ErrorState, SkeletonLines } from '@/components/ui/states'
import { TrackLink } from '@/components/ui/track-link'
import { useT } from '@/context/I18nContext'
import { formatDateTime } from '@/lib/formatDate'
import { getDeliveryHistory, type DeliveryStateStep, type DeliveryStatus } from '@/services/deliveryService'

interface Props {
  announcementId: string
  /** Libellé d'un état, dans la langue active (le même que partout dans la page de suivi). */
  labelOf: (status: DeliveryStatus) => string
  /** Le livreur connu de la page, pour nommer celui d'une étape quand c'est le même. */
  courier?: { id?: string; name?: string }
  trackingCode?: string
  /** Change quand la livraison change d'état, pour relire la chaîne. */
  refreshKey?: string | number
}

/** Un bloc court qui identifie l'étape, à la manière d'un bloc d'une chaîne (ses 6 premiers caractères). */
export function blockRef(id: string): string {
  return id.replace(/-/g, '').slice(0, 6)
}

/** Les états de la livraison comme une chaîne de blocs : chaque carte ouvre ce qui était vrai à cet état. */
export function DeliveryStateChain({ announcementId, labelOf, courier, trackingCode, refreshKey }: Props) {
  const t = useT()
  const [steps, setSteps] = useState<DeliveryStateStep[] | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [retrying, setRetrying] = useState(false)
  const [open, setOpen] = useState<number | null>(null)

  const load = useCallback(async () => {
    setRetrying(true)
    try {
      setSteps(await getDeliveryHistory(announcementId))
      setError(null)
    } catch (e) {
      setError(e)
    } finally {
      setRetrying(false)
    }
  }, [announcementId])

  useEffect(() => { void load() }, [load, refreshKey])

  if (error && !steps) return <ErrorState error={error} onRetry={load} retrying={retrying} />
  if (!steps) return <SkeletonLines lines={3} />
  if (steps.length === 0) return <p className="text-sm text-muted-foreground">{t('ui.chain.empty')}</p>

  const current = open != null ? steps[open] : null
  const courierName = (id?: string | null) => (id && courier?.id === id && courier.name ? courier.name : id ? id.slice(0, 8) : null)

  return (
    <div>
      <ol className="flex items-stretch gap-0 overflow-x-auto pb-3" aria-label={t('ui.chain.title')}>
        {steps.map((s, i) => (
          <li key={s.id} className="flex items-center">
            {i > 0 && <Link2 className="mx-1 h-4 w-4 shrink-0 text-faint" aria-hidden />}
            <button
              type="button"
              onClick={() => setOpen(i)}
              aria-label={t('ui.chain.open', { state: labelOf(s.status), n: i + 1 })}
              className={`flex w-44 shrink-0 flex-col gap-1 rounded-xl border p-3 text-left transition-colors hover:bg-sunken focus-visible:outline-2 focus-visible:outline-accent ${
                i === steps.length - 1 ? 'border-accent/60 bg-accent-soft' : 'border-line bg-panel'
              }`}
            >
              <span className="flex items-center justify-between font-mono text-[11px] text-faint">
                <span>#{i + 1}</span>
                <span>{blockRef(s.id)}</span>
              </span>
              <span className="text-sm font-semibold leading-snug text-ink">{labelOf(s.status)}</span>
              <span className="text-[11.5px] text-muted-foreground">{formatDateTime(s.at)}</span>
              {s.late && <span className="text-[11px] font-medium text-amber-700">{t('ui.chain.late')}</span>}
            </button>
          </li>
        ))}
      </ol>

      <Dialog open={current != null} onOpenChange={(v) => { if (!v) setOpen(null) }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          {current && open != null && (
            <>
              <DialogHeader>
                <DialogTitle>{labelOf(current.status)}</DialogTitle>
                <DialogDescription className="font-mono text-[11px]">
                  #{open + 1} · {blockRef(current.id)} · {formatDateTime(current.at)}
                </DialogDescription>
              </DialogHeader>
              <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-2 text-sm">
                {current.from != null && <Row label={t('ui.chain.previous')} value={labelOf(current.from as DeliveryStatus)} />}
                {courierName(current.courierId) && <Row label={t('ui.chain.courier')} value={courierName(current.courierId)!} />}
                {current.attempts != null && current.attempts > 0 && <Row label={t('ui.chain.attempts')} value={String(current.attempts)} />}
                {current.relayHubId && <Row label={t('ui.chain.relay')} value={current.relayHubId.slice(0, 8)} mono />}
                {current.reason && <Row label={t('ui.chain.reason')} value={current.reason} />}
                {current.estimatedAt && <Row label={t('ui.chain.eta')} value={formatDateTime(current.estimatedAt)} />}
                {current.amount != null && <Row label={t('ui.chain.price')} value={`${current.amount} ${current.currency ?? ''}`.trim()} />}
                {current.late && <Row label={t('ui.chain.late_label')} value={t('ui.chain.late')} />}
              </dl>
              {current.proof && (
                <div className="mt-3 space-y-2 border-t border-hair pt-3">
                  <p className="text-sm font-semibold text-ink">{t('ui.chain.proof')}</p>
                  <div className="flex flex-wrap gap-3">
                    {current.proof.photoUrl && <img src={current.proof.photoUrl} alt={t('ui.chain.proof_photo')} className="h-28 rounded-lg border border-line object-cover" />}
                    {current.proof.signatureUrl && <img src={current.proof.signatureUrl} alt={t('ui.chain.proof_signature')} className="h-28 rounded-lg border border-line bg-white object-contain" />}
                  </div>
                  {current.proof.latitude != null && current.proof.longitude != null && (
                    <p className="font-mono text-[11.5px] text-muted-foreground">{current.proof.latitude.toFixed(5)}, {current.proof.longitude.toFixed(5)}</p>
                  )}
                </div>
              )}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                {trackingCode ? <TrackLink code={trackingCode} /> : <span />}
                <Button variant="outline" size="sm" onClick={() => setOpen(null)}>{t('ui.chain.close')}</Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={mono ? 'font-mono text-[12.5px] text-ink' : 'text-ink'}>{value}</dd>
    </>
  )
}
