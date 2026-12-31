'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { MessageSquare, Star } from 'lucide-react'

import { Avatar, CourierBadge, ModeTag, Place, formatAmount, isQuoteAnnouncement, AnnouncementState } from '@/components/console/parts'
import NegotiationChat from '@/components/chat/NegotiationChat'
import { EASE } from '@/components/motion/primitives'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/layout'
import { ErrorState, SkeletonCards } from '@/components/ui/states'
import { useT } from '@/context/I18nContext'
import { isOpenAnnouncement } from '@/lib/announcementStatus'
import type { AnnouncementResponseDTO, SubscriptionResponseDTO } from '@/services/announcementService'

/** Annonces publiées ou assignées, avec accès aux réponses des livreurs. */
export function ClientResponses({ announcements, loading, error, onRetry, onView }: {
  announcements: AnnouncementResponseDTO[]
  loading: boolean
  error: unknown
  onRetry: () => void
  onView: (a: AnnouncementResponseDTO) => void
}) {
  const t = useT()
  const list = announcements.filter((a) => isOpenAnnouncement(a.status) || a.status === 'ASSIGNED')

  if (error && announcements.length === 0) return <ErrorState error={error} onRetry={onRetry} retrying={loading} />
  if (loading && announcements.length === 0) return <SkeletonCards count={3} />
  if (list.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-line bg-panel">
        <EmptyState icon={<MessageSquare size={20} />} title={t('user.aucune_mission')}>{t('user.creez_une_mission_pour_recevoir')}</EmptyState>
      </div>
    )
  }
  return (
    <div className="space-y-3">
      <AnimatePresence initial={false}>
        {list.map((a, i) => {
          const quote = isQuoteAnnouncement(a)
          const assigned = a.status === 'ASSIGNED'
          return (
            <motion.article
              key={a.id}
              layout
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4, delay: Math.min(i, 8) * 0.05, ease: EASE }}
              className="rounded-xl border border-line bg-panel p-5 transition-colors duration-300 hover:border-accent/40"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate font-serif text-[22px] leading-tight text-ink">{a.title}</h3>
                    <ModeTag quote={quote} />
                    <AnnouncementState status={a.status} />
                  </div>
                  {a.description && <p className="line-clamp-2 text-[13.5px] text-mute">{a.description}</p>}
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                    <Place>{a.pickupAddress?.city || t('freelancer.n_a')} → {a.deliveryAddress?.city || t('freelancer.n_a')}</Place>
                    {a.amount != null && a.amount > 0 ? (
                      <span className="font-serif text-[18px] text-ink tnum">{t('expedition.paymentstepexpedition.fcfa', { toLocaleString: formatAmount(a.amount) })}</span>
                    ) : assigned ? null : (
                      <span className="text-[12.5px] font-medium text-accent-strong">{a.status === 'IN_NEGOTIATION' ? t('user.offres_a_comparer') : t('user.en_attente_d_offres')}</span>
                    )}
                  </div>
                  {assigned && a.assignedDeliveryPersonFirstName && (
                    <CourierBadge first={a.assignedDeliveryPersonFirstName} last={a.assignedDeliveryPersonLastName} phone={a.assignedDeliveryPersonPhone} email={a.assignedDeliveryPersonEmail} />
                  )}
                </div>
                {!assigned && (
                  <Button variant="outline" size="sm" className="w-full sm:w-auto" onClick={() => onView(a)}>
                    <MessageSquare />{t('expedition.user.quoterequeststep.voir_les_reponses')}
                  </Button>
                )}
              </div>
            </motion.article>
          )
        })}
      </AnimatePresence>
    </div>
  )
}

/** Livreurs intéressés par une annonce : offre, note, message, choix et négociation. */
export function SubscriptionsDialog({ open, onOpenChange, announcement, subscriptions, loading, error, onRetry, onChoose, user }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  announcement: AnnouncementResponseDTO | null
  subscriptions: SubscriptionResponseDTO[]
  loading: boolean
  error: unknown
  onRetry: () => void
  onChoose: (sub: SubscriptionResponseDTO) => void
  user?: { id?: string; userType?: string; firstName?: string; lastName?: string }
}) {
  const t = useT()
  const quote = !!announcement && isQuoteAnnouncement(announcement)
  const open_ = announcement?.status !== 'ASSIGNED'
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader className="border-b border-hair pb-4 pr-8">
          <DialogTitle className="font-serif text-[24px] font-normal">{t('user.livreurs_interesses')}</DialogTitle>
          <DialogDescription>{announcement?.title}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-1">
          {error != null && subscriptions.length === 0 ? (
            <ErrorState error={error} onRetry={onRetry} retrying={loading} />
          ) : loading ? (
            <SkeletonCards count={2} />
          ) : subscriptions.length === 0 ? (
            <EmptyState title={quote ? t('user.aucune_offre_de_prix_pour') : t('user.aucun_livreur_n_a_encore')} />
          ) : (
            subscriptions.map((sub, i) => (
              <motion.div
                key={sub.subscriptionId}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: i * 0.06, ease: EASE }}
                className="space-y-3 rounded-xl border border-line bg-sunken/40 p-4 transition-colors hover:border-accent/40"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <Avatar first={sub.firstName || sub.vehicleType} last={sub.lastName} className="size-11" />
                    <div className="min-w-0">
                      <p className="font-medium text-ink">
                        {`${sub.lastName} ${sub.firstName}`.trim() || [sub.vehicleType, sub.vehiclePlate].filter(Boolean).join(' · ') || t('user.livreur_sans_nom')}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12.5px] text-mute tnum">
                        {sub.phone && <span>{sub.phone}</span>}
                        {sub.rating != null && <span className="inline-flex items-center gap-1"><Star size={12} className="fill-warn text-warn" aria-hidden />{sub.rating.toFixed(1)}</span>}
                        {sub.totalDeliveries != null && <span>{t('user.livraisons_2', { totalDeliveries: sub.totalDeliveries })}</span>}
                      </div>
                      {quote && sub.proposedAmount != null && (
                        <p className="mt-2 font-serif text-[22px] leading-none text-ink tnum">
                          {t('freelancer.fcfa', { value: formatAmount(sub.proposedAmount) })}
                          {sub.finalAmount != null && sub.finalAmount !== sub.proposedAmount && (
                            <span className="ml-2 font-sans text-[13px] text-accent-strong">{t('user.negocie_fcfa', { toLocaleString: formatAmount(sub.finalAmount) })}</span>
                          )}
                        </p>
                      )}
                      {sub.message && <p className="mt-2 border-l-2 border-line pl-3 text-[13px] italic text-mute">{sub.message}</p>}
                    </div>
                  </div>
                  {open_ && <Button size="sm" onClick={() => onChoose(sub)}>{quote ? t('user.accept_offer') : t('user.assign')}</Button>}
                </div>
                {quote && open_ && user?.id && announcement && (
                  <NegotiationChat
                    announcementId={announcement.id}
                    currentUserId={user.id}
                    currentUserType={user.userType as any}
                    firstName={user.firstName}
                    lastName={user.lastName}
                    deliveryPersonId={sub.deliveryPersonId}
                    peerName={`${sub.firstName} ${sub.lastName}`}
                  />
                )}
              </motion.div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
