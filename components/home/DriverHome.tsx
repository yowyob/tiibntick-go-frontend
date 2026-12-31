'use client'

import { useT } from '@/context/I18nContext'
import { HomeSection, ModeCard, TodoRow, OtherProfileBanner } from '@/components/home/HomeParts'
import { PageHeader } from '@/components/ui/layout'

/**
 * Accueil de l'espace LIVREUR : « j'exécute des livraisons ».
 * Deux types d'annonces à parcourir :
 *  - Go        : prix fixé par le client → on répond « je suis partant » ;
 *  - Freelancer: demande de devis → on propose son prix (et on peut négocier par chat).
 */
export function DriverHome(props: {
  firstName: string
  loading: boolean
  available: { go: number; quote: number }
  activeCount: number
  /** Offres envoyées qui attendent encore la réponse du client. */
  waitingOffers?: number
  hasClientProfile: boolean
  onNavigate: (tab: string) => void
}) {
  const t = useT()
  const { firstName, loading, available, activeCount, waitingOffers = 0, hasClientProfile, onNavigate } = props

  return (
    <div className="w-full space-y-9">
      <PageHeader
        eyebrow={t('home.driverhome.espace_livreur')}
        title={<>{t('home.clienthome.bonjour')}{firstName ? `, ${firstName}` : ''}</>}
        description={t('home.driverhome.voici_les_courses_qui_vous')}
      />

      <HomeSection title={t('home.driverhome.trouver_une_course')}>
        <div className="grid gap-4 md:grid-cols-2">
          <ModeCard
            mode="go"
            title={t('home.driverhome.annonces_a_prix_fixe')}
            description={t('home.driverhome.le_client_a_fixe_le')}
            cta={t('home.driverhome.voir_les_annonces_go')}
            count={available.go}
            loading={loading}
            onClick={() => onNavigate('annonces')}
          />
          <ModeCard
            mode="freelancer"
            title={t('home.driverhome.demandes_de_devis')}
            description={t('home.driverhome.le_client_demande_un_prix')}
            cta={t('freelancer.proposer_un_prix')}
            count={available.quote}
            loading={loading}
            onClick={() => onNavigate('annonces')}
          />
        </div>
      </HomeSection>

      <HomeSection title={t('home.clienthome.a_suivre')}>
        <div className="grid gap-2">
          <TodoRow label={t('offers.waiting_row')} count={waitingOffers} loading={loading} onClick={() => onNavigate('mes-offres')} index={0} />
          <TodoRow label={t('home.clienthome.livraisons_en_cours')} count={activeCount} loading={loading} onClick={() => onNavigate('livraisons')}  index={1} />
          <TodoRow label={t('home.driverhome.historique_de_mes_livraisons')} onClick={() => onNavigate('historique')}  index={2} />
        </div>
      </HomeSection>

      {!hasClientProfile && (
        <OtherProfileBanner
          text={t('home.driverhome.vous_avez_aussi_des_colis')}
          cta={t('home.driverhome.creer_mon_profil_client')}
          onClick={() => onNavigate('parametres')}
        />
      )}
    </div>
  )
}
