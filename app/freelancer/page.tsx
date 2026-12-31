'use client'
import { useUrlTab } from '@/hooks/useUrlTab'
import { useT } from '@/context/I18nContext'
import { ProfileSwitchCard } from '@/components/auth/ProfileSwitchCard'
import { DriverHome } from '@/components/home/DriverHome'
import { openAuthedEventStream } from '@/lib/authedEventStream'

import { useState, useEffect, useCallback } from 'react'
import { useToast } from '@/hooks/use-toast'
import { Settings, LayoutDashboard, Megaphone, HandHelping, Truck, History, UserCircle, Wallet as WalletIcon, ScrollText, ShieldAlert, WandSparkles, ReceiptText, PackageCheck, MapPinned } from 'lucide-react'
import { AppShell, type NavGroup } from '@/components/shell/AppShell'
import { WalletPanel } from '@/components/wallet/WalletPanel'
import { ProfileCard } from '@/components/profile/ProfileCard'
import { DataRightsCard } from '@/components/account/DataRightsCard'
import { IdentityCard } from '@/components/account/IdentityCard'
import { activeStats, ratingLabel } from '@/lib/auth-mapper'
import { withAuth } from '@/components/hoc/withAuth'
import { useAuth } from '@/context/AuthContext'
import { useRouter, useSearchParams } from 'next/navigation'
import { getPublishedAnnouncements, getDeliveryPersonSubscriptions, AnnouncementResponseDTO, subscribeToAnnouncement } from '@/services/announcementService'
import { DriverDeliveries } from '@/components/freelancer/DriverDeliveries'
import { IncomingParcels } from '@/components/parcel/IncomingParcels'
import { PlaceChangeInbox } from '@/components/freelancer/PlaceChangeInbox'
import { DriverHistory } from '@/components/freelancer/DriverHistory'
import { PoliciesPanel } from '@/components/freelancer/PoliciesPanel'
import { VehiclePanel } from '@/components/freelancer/VehiclePanel'
import { VehicleCapacityBanner } from '@/components/freelancer/VehicleCapacityBanner'
import { AnnouncementsBoard } from '@/components/freelancer/AnnouncementsBoard'
import { TemplatesPanel } from '@/components/billing/TemplatesPanel'
import { InvoicesPanel } from '@/components/billing/InvoicesPanel'
import { RevenuePanel } from '@/components/billing/RevenuePanel'
import apiClient from '@/lib/axios'
import { FreelancerStatusBanner } from '@/components/freelancer/FreelancerStatusBanner'
import { SupportHub } from '@/components/support/SupportHub'
import { missionsForCourier } from '@/lib/supportMissions'
import { PageHeader } from '@/components/ui/layout'
import { isQuoteAnnouncement } from '@/components/console/parts'
import { MyOffers } from '@/components/freelancer/MyOffers'
import { isOpenAnnouncement, offerState } from '@/lib/announcementStatus'

export function FreelancerDashboard() {
  const tr = useT()
  const t = useT()
  const router = useRouter()
  const searchParams = useSearchParams()
  const { toast } = useToast()
  const { user, logout, switchAccount, profiles } = useAuth() as any
  const [activeTab, setActiveTab] = useUrlTab(['accueil', 'annonces', 'mes-offres', 'livraisons', 'demandes-lieu', 'a-recevoir', 'historique', 'politiques', 'tarifs', 'factures', 'portefeuille', 'support', 'profil', 'parametres'], 'accueil')
  const supportPrefill = {
    missionId: searchParams.get('missionId') || undefined,
    trackingCode: searchParams.get('trackingCode') || undefined,
    action: (searchParams.get('action') as 'incident' | 'dispute' | null) || undefined,
    platform: (searchParams.get('platform') as 'GO' | 'FREELANCER' | null) || undefined,
    respondentId: searchParams.get('respondentId') || undefined,
  }

  const freelancerInfo = {
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
    phone: user?.phone || '',
    displayName: `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || user?.email || tr('admin.livreur'),
    rating: ratingLabel(activeStats(user)),
  }

  // ── Annonces / Livraisons state ───────────────────────────────────
  const [availableDeliveries, setAvailableDeliveries] = useState<AnnouncementResponseDTO[]>([])
  const [availableLoading, setAvailableLoading] = useState(false)
  const [availableError, setAvailableError] = useState<unknown>(null)
  const [activeDeliveries, setActiveDeliveries] = useState<AnnouncementResponseDTO[]>([])
  const [activeLoading, setActiveLoading] = useState(false)
  const [offersError, setOffersError] = useState<unknown>(null)
  const [pendingSubscriptions, setPendingSubscriptions] = useState<Set<string>>(new Set())
  const [subscribedIds, setSubscribedIds] = useState<Set<string>>(() => {
    if (typeof window !== 'undefined') {
      try { const s = localStorage.getItem('freelancer_subscribed_ids'); if (s) return new Set(JSON.parse(s)) } catch { }
    }
    return new Set()
  })

  const deliveryPersonIdRef = user?.deliveryPersonId || user?.id

  const fetchAvailableDeliveries = useCallback(async () => {
    setAvailableLoading(true)
    try {
      const data = await getPublishedAnnouncements()
      setAvailableDeliveries(data.filter((a: AnnouncementResponseDTO) => isOpenAnnouncement(a.status)))
      setAvailableError(null)
    } catch (e) { setAvailableError(e) } finally { setAvailableLoading(false) }
  }, [])

  const fetchMyDeliveries = useCallback(async () => {
    if (!deliveryPersonIdRef) return
    setActiveLoading(true)
    try {
      const data = await getDeliveryPersonSubscriptions(deliveryPersonIdRef)
      setActiveDeliveries(data)
      setOffersError(null)
      const apiIds = data.map((a: AnnouncementResponseDTO) => a.id)
      setSubscribedIds(prev => {
        const merged = new Set(prev); apiIds.forEach((id: string) => merged.add(id))
        try { localStorage.setItem('freelancer_subscribed_ids', JSON.stringify([...merged])) } catch { }
        return merged
      })
    } catch (e) { console.error(e); setOffersError(e) } finally { setActiveLoading(false) }
  }, [deliveryPersonIdRef])

  useEffect(() => { fetchAvailableDeliveries(); fetchMyDeliveries() }, [fetchAvailableDeliveries, fetchMyDeliveries])

  // Notifications temps réel : flux SSE du Core (id du PROFIL livreur), JWT en en-tête.
  useEffect(() => {
    const freelancerId = user?.deliveryPersonId
    if (!freelancerId) return
    const stop = openAuthedEventStream(
      `/api/core-gateway/api/notifications/stream/${freelancerId}`,
      () => (typeof window !== 'undefined' ? localStorage.getItem('token') : null),
      (data) => {
        try {
          const ev = JSON.parse(data)
          if (!ev.announcementId) return
          apiClient.get(`/api/announcements/${ev.announcementId}`).then(res => {
            const a = res.data as AnnouncementResponseDTO
            setAvailableDeliveries(prev => prev.find(d => d.id === a.id) ? prev : [a, ...prev])
            toast({ title: tr('freelancer.nouvelle_course_disponible'), description: a.title || tr('freelancer.une_nouvelle_course_correspond_a') })
          })
        } catch { }
      },
    )
    return stop
  }, [user?.deliveryPersonId])

  /** Envoie une candidature (prix fixe) ou une offre (devis). Rejette si le Core refuse : l'appelant décide où le dire. */
  const subscribe = async (deliveryId: string, proposedAmount?: number, message?: string) => {
    if (!user?.id) throw new Error(tr('freelancer.vous_devez_etre_connecte'))
    setPendingSubscriptions(prev => new Set(prev).add(deliveryId))
    try {
      await subscribeToAnnouncement(deliveryId, {
        deliveryPersonId: user.deliveryPersonId || user.id,
        proposedAmount,
        message,
      })
      setSubscribedIds(prev => { const n = new Set(prev); n.add(deliveryId); try { localStorage.setItem('freelancer_subscribed_ids', JSON.stringify([...n])) } catch { }; return n })
      toast({
        title: proposedAmount ? tr('freelancer.offre_envoyee') : tr('freelancer.candidature_envoyee'),
        description: proposedAmount
          ? tr('freelancer.vous_avez_propose_fcfa', { toLocaleString: proposedAmount.toLocaleString() })
          : tr('freelancer.le_client_a_ete_informe'),
      })
      void fetchMyDeliveries()
    } catch (e: any) {
      throw new Error(e?.response?.data?.message || e?.message || tr('freelancer.une_erreur_reseau_est_survenue'))
    } finally {
      setPendingSubscriptions(prev => { const n = new Set(prev); n.delete(deliveryId); return n })
    }
  }

  /** « Je suis partant » (prix fixe) : pas de fenêtre, l'échec passe par une notification. */
  const handleInterest = async (delivery: AnnouncementResponseDTO) => {
    try {
      await subscribe(delivery.id)
    } catch (e: any) {
      toast({ title: tr('expedition.user.quoterequeststep.erreur'), description: e?.message, variant: 'destructive' })
    }
  }

  const openSupport = (action: 'incident' | 'dispute', a: AnnouncementResponseDTO) => {
    setActiveTab('support')
    if (typeof window === 'undefined') return
    const url = new URL(window.location.href)
    url.searchParams.set('tab', 'support')
    url.searchParams.set('action', action)
    url.searchParams.set('missionId', a.deliveryId || a.id || '')
    if (action === 'dispute') url.searchParams.set('respondentId', user?.tenantId || '')
    else url.searchParams.set('platform', a.platform || 'FREELANCER')
    router.replace(url.pathname + '?' + url.searchParams.toString())
  }

  // ── JSX ──────────────────────────────────────────────────────────
  const nav: NavGroup[] = [
    { id: 'work', items: [
      { id: 'accueil', label: tr('user.dashboard'), short: tr('freelancer.accueil'), icon: LayoutDashboard },
      { id: 'annonces', label: tr('freelancer.annonces'), icon: Megaphone },
      { id: 'mes-offres', label: tr('offers.nav'), icon: HandHelping },
      { id: 'livraisons', label: tr('user.livraisons'), icon: Truck },
      { id: 'demandes-lieu', label: tr('placechange.nav'), icon: MapPinned },
      { id: 'a-recevoir', label: tr('incoming.nav'), icon: PackageCheck },
    ] },
    { id: 'records', items: [
      { id: 'historique', label: tr('user.historique'), icon: History },
      { id: 'politiques', label: tr('freelancer.politiques'), icon: ScrollText },
      { id: 'tarifs', label: tr('billing.templatespanel.modeles_tarifaires'), icon: WandSparkles },
      { id: 'factures', label: tr('freelancer.factures_revenus'), icon: ReceiptText },
      { id: 'portefeuille', label: tr('user.portefeuille'), icon: WalletIcon },
      { id: 'support', label: tr('user.support'), icon: ShieldAlert },
    ] },
    { id: 'me', items: [
      { id: 'profil', label: tr('user.mon_profil'), short: tr('freelancer.profil'), icon: UserCircle },
      { id: 'parametres', label: tr('freelancer.parametres'), icon: Settings },
    ] },
  ]

  return (
    <AppShell
      groups={nav}
      active={activeTab}
      onSelect={setActiveTab}
      dock={['accueil', 'livraisons', 'annonces', 'profil']}
      profile={{ name: freelancerInfo.displayName, role: tr('shell.role_driver'), rating: freelancerInfo.rating, email: user?.email }}
      actorId={user?.actorId}
      onLogout={logout}
      onSwitchAccount={user?.via === 'sso' ? switchAccount : undefined}
    >
      <div className="w-full space-y-6">
        <FreelancerStatusBanner />
        <div key={activeTab} className="rise">
          {(activeTab === 'accueil' || activeTab === 'annonces') && <VehicleCapacityBanner onFix={() => setActiveTab('profil')} />}

          {activeTab === 'accueil' && (
            <DriverHome
              firstName={user?.firstName || freelancerInfo.firstName || ''}
              loading={availableLoading || activeLoading}
              available={{
                go: availableDeliveries.filter(d => !isQuoteAnnouncement(d)).length,
                quote: availableDeliveries.filter(d => isQuoteAnnouncement(d)).length,
              }}
              activeCount={activeDeliveries.filter(a => ['accepted'].includes(offerState(a, [user?.deliveryPersonId, user?.id, user?.actorId]))).length}
              waitingOffers={activeDeliveries.filter(a => offerState(a, [user?.deliveryPersonId, user?.id, user?.actorId]) === 'waiting').length}
              hasClientProfile={profiles.includes('client')}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'annonces' && (
            <AnnouncementsBoard
              announcements={availableDeliveries}
              loading={availableLoading}
              error={availableError}
              onRetry={fetchAvailableDeliveries}
              subscribedIds={subscribedIds}
              pendingIds={pendingSubscriptions}
              user={user}
              onInterest={handleInterest}
              onSubmitOffer={(id, amount, message) => subscribe(id, amount, message)}
              onSupport={openSupport}
            />
          )}

          {activeTab === 'mes-offres' && (
            <>
              <PageHeader title={tr('offers.title')} description={tr('offers.desc')} />
              <MyOffers
                announcements={activeDeliveries}
                loading={activeLoading}
                error={offersError}
                onRetry={fetchMyDeliveries}
                myIds={[user?.deliveryPersonId, user?.id, user?.actorId]}
                user={user ?? undefined}
                onGoToListings={() => setActiveTab('annonces')}
                onGoToDeliveries={() => setActiveTab('livraisons')}
              />
            </>
          )}

          {activeTab === 'livraisons' && (
            <>
              <PageHeader title={t('user.livraisons')} description={t('console.driver.deliveries_desc')} />
              <DriverDeliveries
                userId={user?.id}
                freelancerId={user?.deliveryPersonId}
                onGoToAnnouncements={() => setActiveTab('annonces')}
                onChanged={fetchMyDeliveries}
                onSupport={(action, deliveryId) => {
                  setActiveTab('support')
                  const url = new URL(window.location.href)
                  url.searchParams.set('tab', 'support')
                  url.searchParams.set('action', action)
                  url.searchParams.set('missionId', deliveryId)
                  url.searchParams.set('platform', 'FREELANCER')
                  router.replace(url.pathname + '?' + url.searchParams.toString())
                }}
              />
            </>
          )}

          {activeTab === 'demandes-lieu' && (
            <>
              <PageHeader title={t('placechange.nav')} description={t('placechange.courier.page_desc')} />
              <PlaceChangeInbox />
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
              <PageHeader title={t('user.historique')} description={t('console.driver.history_desc')} />
              <DriverHistory freelancerId={user?.deliveryPersonId} />
            </>
          )}

          {activeTab === 'parametres' && (
            <div className="w-full">
              <PageHeader title={t('freelancer.parametres')} description={t('console.settings_desc')} />
              <ProfileSwitchCard />
            </div>
          )}

          {activeTab === 'profil' && (
            <div className="space-y-6">
              <PageHeader title={t('user.mon_profil')} description={t('console.profile_desc')} />
              <ProfileCard role="freelancer" />
              <IdentityCard />
              <VehiclePanel />
              <DataRightsCard />
            </div>
          )}

          {activeTab === 'politiques' && <PoliciesPanel freelancerId={user?.deliveryPersonId} />}

          {activeTab === 'tarifs' && <TemplatesPanel ownerId={user?.id} />}

          {activeTab === 'factures' && (
            <div className="space-y-10">
              <RevenuePanel issuerId={user?.id} />
              <InvoicesPanel mode="issued" />
            </div>
          )}

          {activeTab === 'portefeuille' && (
            <>
              <PageHeader title={t('user.portefeuille')} description={t('console.wallet_desc')} />
              <WalletPanel />
            </>
          )}

          {activeTab === 'support' && (
            <SupportHub
              role="LIVREUR"
              actorId={user?.actorId || user?.deliveryPersonId || user?.id || ''}
              tenantId={user?.tenantId || ''}
              prefill={supportPrefill}
              missions={missionsForCourier(activeDeliveries.filter((a) => offerState(a, [user?.deliveryPersonId, user?.id, user?.actorId]) === 'accepted'))}
            />
          )}
        </div>
      </div>
    </AppShell>
  )
}

export default withAuth(FreelancerDashboard, ['LIVREUR'])
