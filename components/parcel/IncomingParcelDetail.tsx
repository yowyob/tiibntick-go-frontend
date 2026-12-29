'use client'

import { CalendarClock, Check, KeyRound, MapPin, MessageSquare, User } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { CopyCode } from '@/components/ui/copy-code'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DescriptionList } from '@/components/ui/layout'
import { Tag } from '@/components/ui/status'
import { TrackLink } from '@/components/ui/track-link'
import { useT } from '@/context/I18nContext'
import {
  deliveryCodeKey,
  incomingStateKey,
  incomingTitle,
  incomingTone,
  type IncomingParcel,
  type IncomingState,
} from '@/lib/incomingParcels'
import { cn } from '@/lib/utils'

/** Les étapes d'un colis qui avance bien : la fiche montre où il en est. Un incident ou un échec n'est pas une étape. */
const PROGRESS: IncomingState[] = ['PREPARING', 'ON_THE_WAY', 'AT_RELAY', 'DELIVERED']

/**
 * Fiche d'un colis à recevoir. Elle ne montre JAMAIS un code : la liste du Core n'en porte que l'état. Le code de livraison
 * se lit dans la messagerie du colis (message scellé), d'où ce bouton.
 */
export function IncomingParcelDetail({ parcel, onClose, onOpenChat }: { parcel: IncomingParcel; onClose: () => void; onOpenChat: () => void }) {
  const t = useT()
  const title = incomingTitle(parcel, t('incoming.untitled'))
  const at = parcel.state ? PROGRESS.indexOf(parcel.state) : -1
  const code = parcel.deliveryCode
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="flex max-h-[90vh] max-w-lg flex-col gap-4 overflow-y-auto" data-testid="incoming-detail">
        <DialogHeader>
          <DialogTitle className="break-words pr-6">{title}</DialogTitle>
          <DialogDescription>{t('incoming.detail.description')}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <Tag tone={incomingTone(parcel.state)}>{t(incomingStateKey(parcel.state))}</Tag>
          {parcel.trackingCode && <CopyCode value={parcel.trackingCode} what={t('ui.copy.what_tracking')} size="sm" />}
          {parcel.trackingCode && <TrackLink code={parcel.trackingCode} />}
        </div>

        {at >= 0 && (
          <ol className="flex items-center gap-1.5 text-[11.5px]" aria-label={t('incoming.detail.progress')}>
            {PROGRESS.map((s, i) => (
              <li key={s} className={cn('flex min-w-0 flex-1 items-center gap-1.5', i <= at ? 'text-ink' : 'text-faint')} aria-current={i === at ? 'step' : undefined}>
                <span className={cn('flex size-4 shrink-0 items-center justify-center rounded-full border', i <= at ? 'border-accent bg-accent-strong text-accent-ink' : 'border-line')} aria-hidden>{i <= at && <Check size={10} />}</span>
                <span className="truncate">{t(incomingStateKey(s))}</span>
              </li>
            ))}
          </ol>
        )}

        <DescriptionList
          items={[
            ...(parcel.arrival ? [{ label: <span className="inline-flex items-center gap-1.5"><MapPin size={13} aria-hidden />{t('incoming.arrival')}</span>, value: <>{t(parcel.arrival.type === 'RELAY_POINT' ? 'incoming.arrival.relay' : 'incoming.arrival.address')}{parcel.arrival.label && <> · {parcel.arrival.label}</>}</> }] : []),
            ...(parcel.expectedAt ? [{ label: <span className="inline-flex items-center gap-1.5"><CalendarClock size={13} aria-hidden />{t('incoming.expected_label')}</span>, value: t('incoming.expected', { when: parcel.expectedAt }) }] : []),
            ...(parcel.ownerName ? [{ label: <span className="inline-flex items-center gap-1.5"><User size={13} aria-hidden />{t('incoming.sender_label')}</span>, value: t('incoming.sender', { name: parcel.ownerName }) }] : []),
            ...(code ? [{ label: <span className="inline-flex items-center gap-1.5"><KeyRound size={13} aria-hidden />{t('incoming.code_label')}</span>, value: t(deliveryCodeKey(code)) }] : []),
          ]}
        />

        {code === 'TO_EXPECT' && (
          <p className="rounded-lg bg-sunken/60 px-3 py-2 text-[12.5px] leading-relaxed text-mute" data-testid="incoming-detail-code-hint">{t('incoming.detail.code_where')}</p>
        )}
        {code === 'USED' && <p className="text-[12.5px] text-mute">{t('incoming.detail.code_used')}</p>}

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} data-testid="incoming-detail-close">{t('common.fermer')}</Button>
          <Button type="button" onClick={onOpenChat} data-testid="incoming-detail-chat"><MessageSquare className="h-4 w-4" aria-hidden />{t('incoming.open')}</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
