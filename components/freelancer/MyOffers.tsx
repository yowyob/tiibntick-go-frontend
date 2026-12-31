'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { HandHelping } from 'lucide-react'

import NegotiationChat from '@/components/chat/NegotiationChat'
import { Metrics, ModeTag, RouteLine, formatAmount, isQuoteAnnouncement, placeLabel } from '@/components/console/parts'
import { EASE } from '@/components/motion/primitives'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/layout'
import { ErrorState, SkeletonCards } from '@/components/ui/states'
import { Status, type Tone } from '@/components/ui/status'
import { useT } from '@/context/I18nContext'
import { offerState, type OfferState } from '@/lib/announcementStatus'
import type { AnnouncementResponseDTO } from '@/services/announcementService'

const TONE: Record<OfferState, Tone> = {
  waiting: 'warn', accepted: 'ok', done: 'ok', lost: 'neutral', rejected: 'bad', withdrawn: 'neutral', cancelled: 'bad',
}

/** Rang d'affichage : ce qui attend une réponse d'abord, puis ce qui est accepté, puis le reste. */
const RANK: Record<OfferState, number> = { waiting: 0, accepted: 1, done: 2, rejected: 3, lost: 4, withdrawn: 5, cancelled: 6 }

/** Les annonces auxquelles le livreur a répondu (« partant » ou prix proposé), avec l'état de chaque réponse. */
export function MyOffers({ announcements, loading, error, onRetry, myIds, user, onGoToListings, onGoToDeliveries }: {
  announcements: AnnouncementResponseDTO[]
  loading: boolean
  error: unknown
  onRetry: () => void
  /** Identifiants du livreur (profil, acteur) : reconnaître une affectation à soi-même. */
  myIds: Array<string | undefined>
  user?: { id?: string; firstName?: string; lastName?: string }
  onGoToListings: () => void
  onGoToDeliveries: () => void
}) {
  const t = useT()
  const rows = announcements
    .map((a) => ({ a, state: offerState(a, myIds) }))
    .sort((x, y) => RANK[x.state] - RANK[y.state])

  if (error && announcements.length === 0) return <ErrorState error={error} onRetry={onRetry} retrying={loading} />
  if (loading && announcements.length === 0) return <SkeletonCards count={3} />
  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-line bg-panel">
        <EmptyState
          icon={<HandHelping size={20} />}
          title={t('offers.empty_title')}
          action={<Button size="sm" onClick={onGoToListings}>{t('offers.go_listings')}</Button>}
        >
          {t('offers.empty_text')}
        </EmptyState>
      </div>
    )
  }
  return (
    <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
      <AnimatePresence initial={false}>
        {rows.map(({ a, state }, i) => {
          const quote = isQuoteAnnouncement(a)
          const price = a.myResponse?.proposedPrice
          return (
            <motion.article
              key={a.id}
              layout
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4, delay: Math.min(i, 8) * 0.05, ease: EASE }}
              className="flex flex-col gap-4 rounded-xl border border-line bg-panel p-5 transition-colors duration-300 hover:border-accent/40"
              data-offer-state={state}
            >
              <header className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate font-serif text-[22px] leading-tight text-ink">{a.title}</h3>
                  <div className="mt-2"><ModeTag quote={quote} /></div>
                </div>
                <Status value={state} tone={TONE[state]} label={t(`offers.state.${state}`)} />
              </header>
              <RouteLine from={placeLabel(a.pickupAddress, t('freelancer.n_a'))} to={placeLabel(a.deliveryAddress, t('freelancer.n_a'))} />
              <Metrics
                distance={a.distance}
                duration={a.duration}
                amount={price != null ? t('freelancer.fcfa', { value: formatAmount(price) }) : undefined}
                amountLabel={price != null ? t('offers.your_price') : t('offers.fixed_price')}
              />
              <p className="text-[13px] text-mute">{t(`offers.hint.${state}`)}</p>
              <div className="mt-auto flex flex-wrap gap-2">
                {(state === 'accepted' || state === 'done') && (
                  <Button size="sm" className="flex-1" onClick={onGoToDeliveries}>{t('offers.go_deliveries')}</Button>
                )}
                {(state === 'lost' || state === 'rejected') && (
                  <Button size="sm" variant="outline" className="flex-1" onClick={onGoToListings}>{t('offers.go_listings')}</Button>
                )}
              </div>
              {quote && state === 'waiting' && user?.id && (
                <NegotiationChat
                  announcementId={a.id}
                  currentUserId={user.id}
                  currentUserType="LIVREUR"
                  firstName={user.firstName}
                  lastName={user.lastName}
                  peerName={t('chat.role.client')}
                  offeredPrice={a.amount ?? undefined}
                  className="w-full"
                />
              )}
            </motion.article>
          )
        })}
      </AnimatePresence>
    </div>
  )
}
