'use client'

import { CalendarClock, Info, KeyRound, MapPin, MessageSquare, PackageCheck, RefreshCw, User } from 'lucide-react'
import { useCallback, useRef, useState } from 'react'

import { IncomingParcelDetail } from '@/components/parcel/IncomingParcelDetail'
import { ParcelChatDialog } from '@/components/parcel/ParcelChatDialog'
import { useIncomingParcels } from '@/components/parcel/useIncomingParcels'
import { Button } from '@/components/ui/button'
import { CopyCode } from '@/components/ui/copy-code'
import { EmptyState } from '@/components/ui/layout'
import { ErrorState, SkeletonCards, StaleNotice } from '@/components/ui/states'
import { Tag } from '@/components/ui/status'
import { TrackLink } from '@/components/ui/track-link'
import { useT } from '@/context/I18nContext'
import {
  deliveryCodeKey,
  incomingStateKey,
  incomingTitle,
  incomingTone,
  isIncomingClosed,
  type IncomingParcel,
} from '@/lib/incomingParcels'
import { errorText } from '@/lib/client/errors'
import { cn } from '@/lib/utils'

/** Ligne d'information d'une carte : une icône décorative, un intitulé lu par les lecteurs d'écran, la valeur. */
function Fact({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 text-[13px] text-ink">
      <span className="mt-0.5 shrink-0 text-faint" aria-hidden>{icon}</span>
      <span className="sr-only">{label} : </span>
      <span className="min-w-0 break-words">{children}</span>
    </div>
  )
}

function IncomingCard({ parcel, onOpen, onDetail }: { parcel: IncomingParcel; onOpen: (p: IncomingParcel, opener: HTMLElement) => void; onDetail: (p: IncomingParcel, opener: HTMLElement) => void }) {
  const t = useT()
  const title = incomingTitle(parcel, t('incoming.untitled'))
  const closed = isIncomingClosed(parcel)
  const code = parcel.deliveryCode
  return (
    <li className={cn('rounded-xl border border-line bg-panel p-4 sm:p-5', closed && 'bg-panel/60')} data-testid="incoming-card" data-delivery-id={parcel.deliveryId}>
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0 break-words text-[15px] font-semibold leading-snug text-ink">{title}</h2>
        <Tag tone={incomingTone(parcel.state)} className="shrink-0">{t(incomingStateKey(parcel.state))}</Tag>
      </div>

      {parcel.trackingCode && parcel.title && (
        <div className="mt-2 flex flex-wrap items-center gap-2"><CopyCode value={parcel.trackingCode} what={t('ui.copy.what_tracking')} size="sm" /><TrackLink code={parcel.trackingCode} /></div>
      )}

      <div className="mt-3 space-y-1.5">
        {parcel.arrival && (
          <Fact icon={<MapPin size={15} />} label={t('incoming.arrival')}>
            <span className="text-mute">{t(parcel.arrival.type === 'RELAY_POINT' ? 'incoming.arrival.relay' : 'incoming.arrival.address')}</span>
            {parcel.arrival.label && <> · {parcel.arrival.label}</>}
          </Fact>
        )}
        {parcel.expectedAt && (
          <Fact icon={<CalendarClock size={15} />} label={t('incoming.expected_label')}>
            {t('incoming.expected', { when: parcel.expectedAt })}
          </Fact>
        )}
        {parcel.ownerName && (
          <Fact icon={<User size={15} />} label={t('incoming.sender_label')}>
            {t('incoming.sender', { name: parcel.ownerName })}
          </Fact>
        )}
        {code && (
          <Fact icon={<KeyRound size={15} />} label={t('incoming.code_label')}>
            <span className={cn(code === 'TO_EXPECT' ? 'font-medium text-ink' : 'text-mute')}>{t(deliveryCodeKey(code))}</span>
          </Fact>
        )}
      </div>

      {code === 'TO_EXPECT' && <p className="mt-2 text-[12.5px] leading-relaxed text-mute">{t('incoming.code.to_expect_hint')}</p>}

      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={(e) => onDetail(parcel, e.currentTarget)} aria-label={`${t('incoming.detail.open')} — ${title}`} data-testid="incoming-detail-open">
          <Info className="h-4 w-4" aria-hidden />{t('incoming.detail.open')}
        </Button>
        <Button type="button" size="sm" variant={closed ? 'outline' : 'default'} onClick={(e) => onOpen(parcel, e.currentTarget)} aria-label={`${t('incoming.open')} — ${title}`} data-testid="incoming-open">
          <MessageSquare className="h-4 w-4" aria-hidden />{t('incoming.open')}
        </Button>
      </div>
    </li>
  )
}

/**
 * Colis à recevoir : les colis dont la personne connectée est la destinataire. Squelette, erreur avec « Réessayer »,
 * vide expliqué, « Charger plus » ; chaque colis ouvre sa messagerie, où le code de livraison reçu se révèle et se
 * transfère (au livreur ou au guichet de destination).
 */
export function IncomingParcels() {
  const t = useT()
  const s = useIncomingParcels()
  const [open, setOpen] = useState<IncomingParcel | null>(null)
  const [detail, setDetail] = useState<IncomingParcel | null>(null)
  /** Bouton qui a ouvert la messagerie : le clavier y revient à la fermeture (la fenêtre est démontée avec la liste intacte). */
  const opener = useRef<HTMLElement | null>(null)
  const openChat = useCallback((p: IncomingParcel, el: HTMLElement) => { opener.current = el; setOpen(p) }, [])
  const openDetail = useCallback((p: IncomingParcel, el: HTMLElement) => { opener.current = el; setDetail(p) }, [])
  const closeDetail = useCallback(() => {
    setDetail(null)
    const el = opener.current
    opener.current = null
    if (el) setTimeout(() => { if (el.isConnected) el.focus() }, 0)
  }, [])
  const closeChat = useCallback(() => {
    setOpen(null)
    const el = opener.current
    opener.current = null
    // Après le démontage de la fenêtre : Radix rend d'abord la main au corps de la page.
    if (el) setTimeout(() => { if (el.isConnected) el.focus() }, 0)
  }, [])

  if (s.loading && s.items.length === 0) return <SkeletonCards count={3} />
  if (s.error && s.items.length === 0) return <ErrorState error={s.error} onRetry={s.reload} retrying={s.loading} />

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button type="button" variant="outline" size="sm" onClick={s.reload} disabled={s.refreshing} data-testid="incoming-refresh">
          <RefreshCw className={cn('h-4 w-4', s.refreshing && 'animate-spin')} aria-hidden />{t('admin.actualiser')}
        </Button>
      </div>

      {s.refreshError != null && <StaleNotice error={s.refreshError} onRetry={s.reload} retrying={s.refreshing} />}

      {s.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-panel">
          <EmptyState icon={<PackageCheck size={20} />} title={t('incoming.empty.title')}>
            {t('incoming.empty.hint')}
          </EmptyState>
        </div>
      ) : (
        <>
          <ul className="grid gap-4 lg:grid-cols-2" aria-label={t('incoming.list_label')}>
            {s.items.map((p) => <IncomingCard key={p.deliveryId} parcel={p} onOpen={openChat} onDetail={openDetail} />)}
          </ul>

          {s.moreError != null && (
            <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-bad/25 bg-bad/[0.05] px-4 py-3 text-[13.5px]" data-testid="incoming-more-error">
              <span className="min-w-0 flex-1 text-ink">{t('incoming.more_error')} <span className="text-mute">{errorText(s.moreError)}</span></span>
              <Button type="button" size="sm" variant="outline" onClick={s.loadMore}>{t('ui.states.error.retry')}</Button>
            </div>
          )}

          {s.hasMore && s.moreError == null && (
            <div className="flex justify-center">
              <Button type="button" variant="outline" onClick={s.loadMore} loading={s.loadingMore} data-testid="incoming-more">
                {t('incoming.more')}
              </Button>
            </div>
          )}
        </>
      )}

      {detail && (
        <IncomingParcelDetail
          parcel={detail}
          onClose={closeDetail}
          // La fiche cède la place à la messagerie ; à la fermeture de celle-ci le clavier revient sur le bouton « Détails ».
          onOpenChat={() => { setDetail(null); setOpen(detail) }}
        />
      )}

      {open && <ParcelChatDialog parcelId={open.deliveryId} open onOpenChange={(o) => { if (!o) closeChat() }} />}
    </div>
  )
}
