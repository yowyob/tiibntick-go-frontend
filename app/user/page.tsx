'use client'
import { useUrlTab } from '@/hooks/useUrlTab'
import { useT } from '@/context/I18nContext'
import { ProfileSwitchCard } from '@/components/auth/ProfileSwitchCard'
import { ClientHome } from '@/components/home/ClientHome'
import { AddressBook } from '@/components/client/AddressBook'

import { useState, useEffect, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import { ClipboardList, History, Truck, LayoutDashboard, MessageSquare, Plus, UserCircle, Settings, Contact, ShieldAlert, MapPin, Wallet as WalletIcon, ReceiptText, Package, PackageCheck } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { EmptyState, PageHeader } from '@/components/ui/layout'
import { ErrorState, SkeletonCards } from '@/components/ui/states'
import { SupportHub } from '@/components/support/SupportHub'
import { hasDelivery, missionsForClient } from '@/lib/supportMissions'
import { withAuth } from '@/components/hoc/withAuth'
import { useAuth } from '@/context/AuthContext'
import {
  getAnnouncementByClientId,
  deleteAnnouncement,
  publishAnnouncement,
  updateAnnouncement,
  getSubscriptions,
  AnnouncementResponseDTO,
  SubscriptionResponseDTO,
} from '@/services/announcementService'
import { SelectionPaymentDialog } from '@/components/payment/SelectionPaymentDialog'
import { rememberPickupCode } from '@/lib/handoverCodeStore'
import { onNewNotifications } from '@/lib/inboxEvents'
import type { SelectionResult } from '@/services/selectionPaymentService'
import { ProfileCard } from '@/components/profile/ProfileCard'
import { WalletPanel } from '@/components/wallet/WalletPanel'
import { InvoicesPanel } from '@/components/billing/InvoicesPanel'
import { ClientDeliveries } from '@/components/client/ClientDeliveries'
import { IncomingParcels } from '@/components/parcel/IncomingParcels'
import { ClientAnnouncementCard } from '@/components/client/ClientAnnouncementCard'
import { ClientResponses, SubscriptionsDialog } from '@/components/client/ClientResponses'
import { ContactsPanel } from '@/components/client/ContactsPanel'
import { AnnouncementDetails, type EditableFields } from '@/components/console/AnnouncementDetails'
import { isQuoteAnnouncement } from '@/components/console/parts'
import { activeStats, ratingLabel } from '@/lib/auth-mapper'
import { getRoute } from '@/services/routing'
import { isOpenAnnouncement } from '@/lib/announcementStatus'
import { AppShell, type NavGroup } from '@/components/shell/AppShell'

export function GoLanding() {
  const tr = useT()
  const t = useT()
  const router = useRouter()
  const searchParams = useSearchParams()
  const { user, logout, switchAccount, profiles } = useAuth()
  const [activeTab, setActiveTab] = useUrlTab(['accueil', 'missions', 'reponses', 'livraisons', 'a-recevoir', 'historique', 'contacts', 'adresses', 'portefeuille', 'factures', 'support', 'profil', 'parametres'], 'accueil')
  const supportPrefill = {
    missionId: searchParams.get('missionId') || undefined,
    trackingCode: searchParams.get('trackingCode') || undefined,
    action: (searchParams.get('action') as 'incident' | 'dispute' | null) || undefined,
    platform: (searchParams.get('platform') as 'GO' | 'FREELANCER' | null) || undefined,
    respondentId: searchParams.get('respondentId') || undefined,
  }

  const [selectedAnnouncement, setSelectedAnnouncement] = useState<any>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [myAnnouncements, setMyAnnouncements] = useState<AnnouncementResponseDTO[]>([])
  const [announcementsError, setAnnouncementsError] = useState<unknown>(null)
  const [route, setRoute] = useState<any>(null)

  // Réponses : annonces publiées + livreurs intéressés
  const [responsesAnnouncements, setResponsesAnnouncements] = useState<AnnouncementResponseDTO[]>([])
  const [responsesLoading, setResponsesLoading] = useState(false)
  const [responsesError, setResponsesError] = useState<unknown>(null)
  const [selectedResponseAnnouncement, setSelectedResponseAnnouncement] = useState<AnnouncementResponseDTO | null>(null)
  const [subscriptions, setSubscriptions] = useState<SubscriptionResponseDTO[]>([])
  const [subscriptionsLoading, setSubscriptionsLoading] = useState(false)
  const [subscriptionsError, setSubscriptionsError] = useState<unknown>(null)
  const [subscriptionsDialogOpen, setSubscriptionsDialogOpen] = useState(false)
  const [selectionTarget, setSelectionTarget] = useState<SubscriptionResponseDTO | null>(null)

  const fetchAnnouncements = useCallback(async () => {
    if (!user?.clientId) return
    setLoading(true)
    try {
      setMyAnnouncements(await getAnnouncementByClientId(user.clientId))
      setAnnouncementsError(null)
    } catch (error) {
      setAnnouncementsError(error)
    } finally {
      setLoading(false)
    }
  }, [user?.clientId])

  const fetchResponsesAnnouncements = useCallback(async () => {
    if (!user?.clientId) return
    setResponsesLoading(true)
    try {
      setResponsesAnnouncements(await getAnnouncementByClientId(user.clientId))
      setResponsesError(null)
    } catch (error) {
      setResponsesError(error)
    } finally {
      setResponsesLoading(false)
    }
  }, [user?.clientId])

  useEffect(() => {
    if (activeTab === 'missions' || activeTab === 'accueil') void fetchAnnouncements()
    if (activeTab === 'reponses') void fetchResponsesAnnouncements()
  }, [activeTab, fetchAnnouncements, fetchResponsesAnnouncements])

  // Notification du Core (offre reçue, livreur affecté, état de livraison…) : on recharge les annonces affichées.
  useEffect(() => onNewNotifications(() => {
    if (activeTab === 'missions' || activeTab === 'accueil') void fetchAnnouncements()
    if (activeTab === 'reponses') void fetchResponsesAnnouncements()
  }))

  const loadSubscriptions = async (announcement: AnnouncementResponseDTO) => {
    setSubscriptionsLoading(true)
    setSubscriptionsError(null)
    try {
      setSubscriptions(await getSubscriptions(announcement.id))
    } catch (error) {
      setSubscriptionsError(error)
      setSubscriptions([])
    } finally {
      setSubscriptionsLoading(false)
    }
  }

  const handleViewSubscriptions = (announcement: AnnouncementResponseDTO) => {
    setSelectedResponseAnnouncement(announcement)
    setSubscriptions([])
    setSubscriptionsDialogOpen(true)
    void loadSubscriptions(announcement)
  }

  /** Le client a choisi un livreur : le paiement est sécurisé (séquestre ou espèces) avant l'élection. */
  const handleAssignDeliveryPerson = (sub: SubscriptionResponseDTO) => {
    if (!selectedResponseAnnouncement) return
    setSelectionTarget(sub)
  }

  const handleSelectionDone = (result: SelectionResult) => {
    const updated = result.announcement
    rememberPickupCode(updated?.id, updated?.confirmationCode)
    const quote = !!selectedResponseAnnouncement && isQuoteAnnouncement(selectedResponseAnnouncement)
    if (updated?.id) {
      setResponsesAnnouncements(prev => prev.map(a => a.id === updated.id ? updated : a))
      setMyAnnouncements(prev => prev.map(a => a.id === updated.id ? updated : a))
      setSelectedResponseAnnouncement(updated)
    }
    setSelectionTarget(null)
    setSubscriptionsDialogOpen(false)
    const trackHint = updated?.trackingCode ? ` — suivi ${updated.trackingCode}` : ''
    toast.success(
      quote
        ? tr('user.offre_acceptee_a_fcfa_livraison', { value: updated?.amount?.toLocaleString() ?? '', trackHint, otpHint: '' })
        : tr('user.livreur_assigne_avec_succes', { trackHint, otpHint: '' })
    )
  }

  useEffect(() => {
    const a = selectedAnnouncement
    if (a?.pickupAddress?.latitude && a?.pickupAddress?.longitude && a?.deliveryAddress?.latitude && a?.deliveryAddress?.longitude) {
      getRoute(a.pickupAddress.latitude, a.pickupAddress.longitude, a.deliveryAddress.latitude, a.deliveryAddress.longitude, a.transportMethod || 'driving')
        .then(setRoute)
        .catch(() => setRoute(null))
    } else {
      setRoute(null)
    }
  }, [selectedAnnouncement])

  const handlePublishAnnouncement = async (id: string) => {
    try {
      await publishAnnouncement(id)
      toast.success(tr('user.mission_publiee_avec_succes'))
      void fetchAnnouncements()
    } catch (error) {
      toast.error(tr('user.erreur_lors_de_la_publication'))
    }
  }

  // Suppression : confirmation, bouton occupé, la boîte reste ouverte si le Core refuse.
  const [announcementToDelete, setAnnouncementToDelete] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const executeDelete = async () => {
    if (!announcementToDelete) return
    setDeleting(true)
    try {
      await deleteAnnouncement(announcementToDelete)
      toast.success(tr('user.mission_supprimee_avec_succes'))
      setMyAnnouncements((prev) => prev.filter((ann) => ann.id !== announcementToDelete))
      setAnnouncementToDelete(null)
    } catch (error) {
      toast.error(tr('user.erreur_lors_de_la_suppression'))
    } finally {
      setDeleting(false)
    }
  }

  /** Enregistre les modifications ; l'erreur remonte à la fenêtre de détails, qui la montre et garde les saisies. */
  const handleUpdateAnnouncement = async (fields: EditableFields) => {
    const a = selectedAnnouncement
    if (!a) return
    const updated = await updateAnnouncement(a.id, {
      clientId: a.clientId,
      title: a.title,
      description: a.description,
      recipientFirstName: a.recipientFirstName,
      recipientLastName: a.recipientLastName,
      recipientEmail: a.recipientEmail,
      recipientPhone: a.recipientPhone,
      shipperFirstName: a.shipperFirstName,
      shipperLastName: a.shipperLastName,
      shipperEmail: a.shipperEmail,
      shipperPhone: a.shipperPhone,
      amount: fields.amount ?? a.amount,
      signatureUrl: a.signatureUrl,
      paymentMethod: a.paymentMethod,
      transportMethod: a.transportMethod,
      distance: a.distance,
      duration: a.duration,
      pickupAddress: a.pickupAddress,
      deliveryAddress: a.deliveryAddress,
      packet: { ...a.packet, ...(fields.packet.designation ? { designation: fields.packet.designation } : {}), ...(fields.packet.description ? { description: fields.packet.description } : {}) },
    } as any)
    setMyAnnouncements((prev) => prev.map((ann) => (ann.id === updated.id ? updated : ann)))
    setSelectedAnnouncement(updated)
    toast.success(tr('user.mission_mise_a_jour_avec'))
  }

  /** Ouvre l'onglet Support prérempli pour un litige sur l'annonce. */
  const openDispute = (a: any) => {
    setDetailsOpen(false)
    setActiveTab('support')
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href)
      url.searchParams.set('tab', 'support')
      url.searchParams.set('action', 'dispute')
      url.searchParams.set('missionId', a?.deliveryId || a?.id || '')
      url.searchParams.set('respondentId', a?.assignedDeliveryPersonId || '')
      url.searchParams.set('platform', a?.platform || (a?.pricingMode === 'QUOTE' ? 'FREELANCER' : 'GO'))
      router.replace(url.pathname + '?' + url.searchParams.toString())
    }
  }

  // Identité de session ; la note vient du profil Core (jamais de valeur par défaut inventée).
  const clientInfo = {
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
    rating: ratingLabel(activeStats(user)),
  }

  const nav: NavGroup[] = [
    { id: 'work', items: [
      { id: 'accueil', label: t('user.dashboard'), short: tr('freelancer.accueil'), icon: LayoutDashboard },
      { id: 'missions', label: t('user.mes_annonces'), short: tr('freelancer.annonces'), icon: ClipboardList },
      { id: 'reponses', label: t('user.reponses'), icon: MessageSquare },
      { id: 'livraisons', label: t('user.livraisons'), icon: Truck },
      { id: 'a-recevoir', label: t('incoming.nav'), icon: PackageCheck },
      { id: 'historique', label: t('user.historique'), icon: History },
      { id: 'contacts', label: t('user.contacts'), icon: Contact },
      { id: 'adresses', label: t('user.adresses'), icon: MapPin },
    ] },
    { id: 'money', items: [
      { id: 'portefeuille', label: t('user.portefeuille'), icon: WalletIcon },
      { id: 'factures', label: t('user.mes_factures'), icon: ReceiptText },
      { id: 'support', label: t('user.support'), icon: ShieldAlert },
    ] },
    { id: 'me', items: [
      { id: 'profil', label: t('user.mon_profil'), short: tr('freelancer.profil'), icon: UserCircle },
      { id: 'parametres', label: t('freelancer.parametres'), icon: Settings },
    ] },
  ]

  return (
    <>
      <AppShell
        groups={nav}
        active={activeTab}
        onSelect={setActiveTab}
        dock={['accueil', 'missions', 'livraisons', 'profil']}
        profile={{ name: `${clientInfo.lastName} ${clientInfo.firstName}`.trim(), role: t('admin.client'), rating: clientInfo.rating, email: user?.email }}
        actorId={user?.actorId}
        onLogout={logout}
      onSwitchAccount={user?.via === 'sso' ? switchAccount : undefined}
        sendParcel
      >
        <div key={activeTab} className="rise">
          {activeTab === 'accueil' && (
            <ClientHome
              firstName={user?.firstName || clientInfo.firstName || ''}
              loading={loading}
              counts={{
                awaiting: myAnnouncements.filter(a => isOpenAnnouncement(a.status)).length,
                inProgress: myAnnouncements.filter(a => a.status === 'ASSIGNED' || a.status === 'IN_PROGRESS').length,
                done: myAnnouncements.filter(a => a.status === 'DELIVERED' || a.status === 'COMPLETED').length,
              }}
              hasDriverProfile={profiles.includes('freelancer')}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'missions' && (
            <>
              <PageHeader
                title={t('user.mes_annonces_2')}
                description={t('console.client.missions_desc')}
                actions={<Button onClick={() => router.push('/send-parcel')}><Plus />{t('user.publier_une_annonce')}</Button>}
              />
              {announcementsError && myAnnouncements.length === 0 ? (
                <ErrorState error={announcementsError} onRetry={fetchAnnouncements} retrying={loading} />
              ) : loading && myAnnouncements.length === 0 ? (
                <SkeletonCards count={4} />
              ) : myAnnouncements.length === 0 ? (
                <div className="rounded-xl border border-dashed border-line bg-panel">
                  <EmptyState
                    icon={<Package size={20} />}
                    title={t('freelancer.aucune_annonce_disponible')}
                    action={<Button onClick={() => router.push('/send-parcel')}><Plus />{t('user.publier_ma_premiere_annonce')}</Button>}
                  >
                    {t('user.vous_n_avez_pas_encore')}
                  </EmptyState>
                </div>
              ) : (
                <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
                  <AnimatePresence initial={false}>
                    {myAnnouncements.map((announcement, i) => (
                      <ClientAnnouncementCard
                        key={announcement.id}
                        a={announcement}
                        index={i}
                        userId={user?.id}
                        onDetails={() => { setSelectedAnnouncement(announcement); setDetailsOpen(true) }}
                        onDelete={() => setAnnouncementToDelete(announcement.id)}
                        onPublish={() => void handlePublishAnnouncement(announcement.id)}
                      />
                    ))}
                  </AnimatePresence>
                </div>
              )}
            </>
          )}

          {activeTab === 'reponses' && (
            <>
              <PageHeader title={t('user.reponses_aux_missions')} description={t('user.go_choisissez_parmi_les_livreurs')} />
              <ClientResponses
                announcements={responsesAnnouncements}
                loading={responsesLoading}
                error={responsesError}
                onRetry={fetchResponsesAnnouncements}
                onView={handleViewSubscriptions}
              />
              <SubscriptionsDialog
                open={subscriptionsDialogOpen}
                onOpenChange={setSubscriptionsDialogOpen}
                announcement={selectedResponseAnnouncement}
                subscriptions={subscriptions}
                loading={subscriptionsLoading}
                error={subscriptionsError}
                onRetry={() => selectedResponseAnnouncement && void loadSubscriptions(selectedResponseAnnouncement)}
                onChoose={handleAssignDeliveryPerson}
                user={user ?? undefined}
              />
              {selectionTarget && selectedResponseAnnouncement && (
                <SelectionPaymentDialog
                  open
                  onOpenChange={(o) => { if (!o) setSelectionTarget(null) }}
                  announcementId={selectedResponseAnnouncement.id}
                  responseId={selectionTarget.subscriptionId}
                  courierName={`${selectionTarget.firstName} ${selectionTarget.lastName}`.trim()}
                  onDone={handleSelectionDone}
                />
              )}
            </>
          )}

          {activeTab === 'livraisons' && (
            <>
              <PageHeader title={t('user.mes_livraisons')} description={t('user.suivez_vos_livraisons_en_cours')} />
              <ClientDeliveries clientId={user?.clientId} mode="active" onPublish={() => router.push('/send-parcel')} onOpenWallet={() => setActiveTab('portefeuille')} />
            </>
          )}

          {activeTab === 'a-recevoir' && (
            <>
              <PageHeader title={t('incoming.nav')} description={t('incoming.page_desc')} />
              <IncomingParcels />
            </>
          )}

          {activeTab === 'historique' && (
            <>
              <PageHeader title={t('user.historique')} description={t('user.vos_livraisons_terminees_notez_le')} />
              <ClientDeliveries clientId={user?.clientId} mode="done" onOpenWallet={() => setActiveTab('portefeuille')} />
            </>
          )}

          {activeTab === 'adresses' && <AddressBook userKey={user?.clientId || user?.id || 'anon'} />}

          {activeTab === 'contacts' && <ContactsPanel userId={user?.id} />}

          {activeTab === 'parametres' && (
            <div className="w-full">
              <PageHeader title={t('freelancer.parametres')} description={t('console.settings_desc')} />
              <ProfileSwitchCard />
            </div>
          )}

          {activeTab === 'profil' && (
            <>
              <PageHeader title={t('user.mon_profil')} description={t('console.profile_desc')} />
              <ProfileCard role="client" />
            </>
          )}

          {activeTab === 'portefeuille' && (
            <>
              <PageHeader title={t('user.portefeuille')} description={t('console.wallet_desc')} />
              <WalletPanel />
            </>
          )}

          {activeTab === 'factures' && <InvoicesPanel mode="mine" />}

          {activeTab === 'support' && (
            <SupportHub
              role="CLIENT"
              actorId={user?.actorId || user?.clientId || user?.id || ''}
              tenantId={user?.tenantId || ''}
              prefill={{ ...supportPrefill, platform: supportPrefill.platform || 'FREELANCER' }}
              missions={missionsForClient(myAnnouncements)}
            />
          )}
        </div>
      </AppShell>

      <AnnouncementDetails
        announcement={selectedAnnouncement}
        open={detailsOpen}
        onOpenChange={(o) => { setDetailsOpen(o); if (!o) setSelectedAnnouncement(null) }}
        route={route}
        onSave={handleUpdateAnnouncement}
        footer={selectedAnnouncement && hasDelivery(selectedAnnouncement) ? <Button onClick={() => openDispute(selectedAnnouncement)}><ShieldAlert />{t('freelancer.ouvrir_un_litige')}</Button> : undefined}
      />

      <AlertDialog open={!!announcementToDelete} onOpenChange={(o) => { if (!o && !deleting) setAnnouncementToDelete(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('user.etes_vous_absolument_sur')}</AlertDialogTitle>
            <AlertDialogDescription>{t('user.cette_action_est_irreversible_elle')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>{t('admin.annuler')}</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); void executeDelete() }} disabled={deleting} className="bg-bad text-white hover:bg-bad/90">
              {t('user.supprimer_definitivement')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

export default withAuth(GoLanding, ['CLIENT'])
