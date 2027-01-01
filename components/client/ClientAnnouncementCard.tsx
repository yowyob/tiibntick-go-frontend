'use client'

import { motion } from 'framer-motion'
import { useState } from 'react'

import { AnnouncementState, CourierBadge, Metrics, ModeTag, RouteLine, formatAmount, isQuoteAnnouncement, placeLabel } from '@/components/console/parts'
import { HandoverCodesCard } from '@/components/client/HandoverCodesCard'
import { NeedDestinationButton } from '@/components/destination/NeedDestinationManager'
import { EASE } from '@/components/motion/primitives'
import { Button } from '@/components/ui/button'
import { TrackLink } from '@/components/ui/track-link'
import { useT } from '@/context/I18nContext'
import { isOpenAnnouncement } from '@/lib/announcementStatus'
import type { AnnouncementResponseDTO } from '@/services/announcementService'

/** Une annonce du client : état, trajet, chiffres, livreur assigné, codes de remise et actions. */
export function ClientAnnouncementCard({ a, userId, index, onDetails, onDelete, onPublish }: {
  a: AnnouncementResponseDTO
  userId?: string
  index: number
  onDetails: () => void
  onDelete: () => void
  onPublish: () => void
}) {
  const t = useT()
  const quote = isQuoteAnnouncement(a)
  const assigned = a.status === 'ASSIGNED'
  const published = isOpenAnnouncement(a.status)
  /** Le destinataire ou le lieu a changé : le Core a émis un nouveau code de livraison, la carte des codes se relit. */
  const [codesVersion, setCodesVersion] = useState(0)
  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.2 } }}
      transition={{ duration: 0.45, delay: Math.min(index, 8) * 0.05, ease: EASE }}
      whileHover={{ y: -3 }}
      className="flex flex-col gap-4 rounded-xl border border-line bg-panel p-5 transition-[border-color,box-shadow] duration-300 hover:border-accent/40 hover:shadow-[0_16px_40px_-26px_color-mix(in_oklab,var(--accent)_60%,transparent)]"
    >
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-serif text-[22px] leading-tight text-ink">{a.title || t('freelancer.annonce_freelancer')}</h3>
          <p className="mt-1 truncate font-mono text-[11px] text-faint">{a.trackingCode || a.id.slice(0, 8)}</p>
          {a.trackingCode && <TrackLink code={a.trackingCode} className="mt-2" />}
        </div>
        <AnnouncementState status={a.status} />
      </header>
      <div><ModeTag quote={quote} /></div>
      <RouteLine from={placeLabel(a.pickupAddress)} to={placeLabel(a.deliveryAddress)} />
      <Metrics
        distance={a.distance}
        duration={a.duration}
        amount={a.amount != null && a.amount > 0 ? t('freelancer.fcfa', { value: formatAmount(a.amount) }) : undefined}
        amountLabel={a.amount != null && a.amount > 0 ? undefined : quote && !assigned ? (a.status === 'IN_NEGOTIATION' ? t('user.offres_a_comparer') : t('user.en_attente_d_offres')) : undefined}
      />
      {assigned && a.assignedDeliveryPersonFirstName && (
        <CourierBadge first={a.assignedDeliveryPersonFirstName} last={a.assignedDeliveryPersonLastName} phone={a.assignedDeliveryPersonPhone} />
      )}
      {assigned && <HandoverCodesCard announcementId={a.id} userId={userId} reloadKey={codesVersion} />}
      <div className="mt-auto flex flex-wrap gap-2 pt-1">
        <Button size="sm" variant="outline" className="flex-1" onClick={onDetails}>{t('user.voir_details')}</Button>
        {!quote && (assigned || published) && <NeedDestinationButton announcementId={a.id} userId={userId} courierElected={assigned} onChanged={() => setCodesVersion((v) => v + 1)} />}
        {a.status === 'DRAFT' && <Button size="sm" className="flex-1" onClick={onPublish}>{t('user.publier')}</Button>}
        {(published || a.status === 'DRAFT') && <Button size="sm" variant="ghost" className="text-bad hover:bg-bad/10 hover:text-bad" onClick={onDelete}>{t('user.retirer')}</Button>}
      </div>
    </motion.article>
  )
}
