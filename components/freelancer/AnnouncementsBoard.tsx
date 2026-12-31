'use client'

import { hasDelivery } from '@/lib/supportMissions'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, Megaphone, ShieldAlert } from 'lucide-react'
import { useEffect, useState } from 'react'

import NegotiationChat from '@/components/chat/NegotiationChat'
import { AnnouncementDetails } from '@/components/console/AnnouncementDetails'
import { Metrics, ModeTag, RouteLine, Segmented, formatAmount, isQuoteAnnouncement, placeLabel } from '@/components/console/parts'
import { EASE } from '@/components/motion/primitives'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { EmptyState, Notice, PageHeader } from '@/components/ui/layout'
import { ErrorState, SkeletonCards } from '@/components/ui/states'
import { useT } from '@/context/I18nContext'
import { errorText } from '@/lib/client/errors'
import type { AnnouncementResponseDTO } from '@/services/announcementService'
import { getRoute } from '@/services/routing'

type Filter = 'ALL' | 'GO' | 'FREELANCER'

/** Annonces ouvertes aux livreurs : filtre par mode, carte par annonce, offre de prix, détails. */
export function AnnouncementsBoard({ announcements, loading, error, onRetry, subscribedIds, pendingIds, user, onInterest, onSubmitOffer, onSupport }: {
  announcements: AnnouncementResponseDTO[]
  loading: boolean
  error: unknown
  onRetry: () => void
  subscribedIds: Set<string>
  pendingIds: Set<string>
  user?: { id?: string; firstName?: string; lastName?: string }
  /** Prix fixe : « je suis partant ». Gère lui-même l'annonce de son échec. */
  onInterest: (a: AnnouncementResponseDTO) => void
  /** Devis : envoie l'offre ; rejette en cas d'échec (l'erreur s'affiche dans la fenêtre). */
  onSubmitOffer: (id: string, amount: number, message: string) => Promise<void>
  onSupport: (action: 'incident' | 'dispute', a: AnnouncementResponseDTO) => void
}) {
  const t = useT()
  const [filter, setFilter] = useState<Filter>('ALL')
  const [selected, setSelected] = useState<AnnouncementResponseDTO | null>(null)
  const [route, setRoute] = useState<any>(null)
  const [offerFor, setOfferFor] = useState<AnnouncementResponseDTO | null>(null)
  const [amount, setAmount] = useState('')
  const [message, setMessage] = useState('')
  const [touched, setTouched] = useState(false)
  const [sending, setSending] = useState(false)
  const [offerError, setOfferError] = useState<unknown>(null)

  useEffect(() => {
    const a: any = selected
    if (!a?.pickupAddress?.latitude || !a?.deliveryAddress?.latitude) { setRoute(null); return }
    getRoute(a.pickupAddress.latitude, a.pickupAddress.longitude, a.deliveryAddress.latitude, a.deliveryAddress.longitude, a.transportMethod === 'bike' ? 'bike' : 'driving')
      .then(setRoute).catch(() => setRoute(null))
  }, [selected])

  const shown = announcements.filter((d) => filter === 'ALL' || d.platform === filter || (!d.platform && filter === 'GO'))
  const amountNumber = parseInt(amount, 10)
  const amountInvalid = touched && !(amountNumber > 0)

  const closeOffer = () => { setOfferFor(null); setAmount(''); setMessage(''); setTouched(false); setOfferError(null) }
  const sendOffer = async () => {
    setTouched(true)
    if (!offerFor || !(amountNumber > 0)) return
    setSending(true)
    setOfferError(null)
    try {
      await onSubmitOffer(offerFor.id, amountNumber, message)
      closeOffer()
    } catch (err) {
      setOfferError(err)
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <PageHeader
        title={t('freelancer.annonces')}
        description={t('console.driver.announcements_desc')}
        actions={
          <Segmented<Filter>
            label={t('freelancer.annonces')}
            value={filter}
            onChange={setFilter}
            options={[
              { id: 'ALL', label: t('freelancer.toutes') },
              { id: 'GO', label: t('freelancer.go_prix_fixe') },
              { id: 'FREELANCER', label: t('freelancer.freelancer_devis') },
            ]}
          />
        }
      />

      {error && announcements.length === 0 ? (
        <ErrorState error={error} onRetry={onRetry} retrying={loading} />
      ) : loading && announcements.length === 0 ? (
        <SkeletonCards count={4} />
      ) : shown.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-panel">
          <EmptyState icon={<Megaphone size={20} />} title={t('freelancer.aucune_annonce_disponible')}>{t('freelancer.revenez_plus_tard_pour_voir')}</EmptyState>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          <AnimatePresence initial={false}>
            {shown.map((d, i) => {
              const quote = isQuoteAnnouncement(d)
              const taken = pendingIds.has(d.id) || subscribedIds.has(d.id)
              return (
                <motion.article
                  key={d.id}
                  layout
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.2 } }}
                  transition={{ duration: 0.45, delay: Math.min(i, 8) * 0.05, ease: EASE }}
                  whileHover={{ y: -3 }}
                  className="flex flex-col gap-4 rounded-xl border border-line bg-panel p-5 transition-[border-color,box-shadow] duration-300 hover:border-accent/40 hover:shadow-[0_16px_40px_-26px_color-mix(in_oklab,var(--accent)_60%,transparent)]"
                >
                  <header className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate font-serif text-[22px] leading-tight text-ink">{d.title}</h3>
                      <div className="mt-2"><ModeTag quote={quote} /></div>
                    </div>
                  </header>
                  {d.description && <p className="line-clamp-2 text-[13.5px] text-mute">{d.description}</p>}
                  <RouteLine from={placeLabel(d.pickupAddress, t('freelancer.n_a'))} to={placeLabel(d.deliveryAddress, t('freelancer.n_a'))} />
                  <Metrics
                    distance={d.distance}
                    duration={d.duration}
                    amount={!quote && d.amount != null ? t('freelancer.fcfa', { value: formatAmount(d.amount) }) : undefined}
                    amountLabel={quote ? t('freelancer.proposez_votre_tarif') : undefined}
                  />
                  <div className="mt-auto flex gap-2">
                    <Button size="sm" variant="outline" className="flex-1" onClick={() => setSelected(d)}>{t('freelancer.voir_les_details')}</Button>
                    <Button
                      size="sm"
                      className="flex-1"
                      disabled={taken}
                      onClick={() => (quote ? (setOfferFor(d), setAmount(''), setMessage('')) : onInterest(d))}
                    >
                      {taken ? t('admin.en_attente') : quote ? t('freelancer.proposer_un_prix') : t('freelancer.je_suis_partant')}
                    </Button>
                  </div>
                  {quote && user?.id && subscribedIds.has(d.id) && (
                    <NegotiationChat
                      announcementId={d.id}
                      currentUserId={user.id}
                      currentUserType="LIVREUR"
                      firstName={user.firstName}
                      lastName={user.lastName}
                      peerName={t('chat.role.client')}
                      offeredPrice={d.amount ?? undefined}
                      className="w-full"
                    />
                  )}
                </motion.article>
              )
            })}
          </AnimatePresence>
        </div>
      )}

      <Dialog open={!!offerFor} onOpenChange={(o) => { if (!o && !sending) closeOffer() }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-[24px] font-normal">{t('freelancer.proposer_un_prix')}</DialogTitle>
            <DialogDescription>{offerFor?.title || t('freelancer.annonce_freelancer')} — {t('freelancer.le_client_comparera_votre_offre')}</DialogDescription>
          </DialogHeader>
          <form className="space-y-4 py-1" noValidate onSubmit={(e) => { e.preventDefault(); void sendOffer() }}>
            <Field label={t('freelancer.votre_tarif_fcfa')} required error={amountInvalid ? t('freelancer.indiquez_un_tarif_positif') : undefined}>
              <Input type="number" min={1} inputMode="numeric" placeholder={t('freelancer.ex_2500')} value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
            </Field>
            <Field label={t('freelancer.message_optionnel')}>
              <Input placeholder={t('freelancer.ex_je_peux_passer_dans')} value={message} onChange={(e) => setMessage(e.target.value)} />
            </Field>
            {offerError != null && <Notice tone="bad" title={t('expedition.user.quoterequeststep.erreur')}>{errorText(offerError)}</Notice>}
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={closeOffer} disabled={sending}>{t('admin.annuler')}</Button>
              <Button type="submit" loading={sending}>{t('freelancer.envoyer_mon_offre')}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AnnouncementDetails
        announcement={selected}
        open={!!selected}
        onOpenChange={(o) => { if (!o) setSelected(null) }}
        route={route}
        footer={selected && hasDelivery(selected) ? (
          <>
            <Button variant="outline" onClick={() => { const a = selected!; setSelected(null); onSupport('incident', a) }}><AlertTriangle />{t('freelancer.signaler_un_incident')}</Button>
            <Button onClick={() => { const a = selected!; setSelected(null); onSupport('dispute', a) }}><ShieldAlert />{t('freelancer.ouvrir_un_litige')}</Button>
          </>
        ) : undefined}
      />
    </>
  )
}
