'use client'

import { useT } from '@/context/I18nContext'
import { useRouter } from 'next/navigation'
import { HomeSection, ModeCard, TodoRow, OtherProfileBanner } from '@/components/home/HomeParts'
import { PageHeader } from '@/components/ui/layout'

/**
 * Accueil de l'espace CLIENT : « je demande une livraison ».
 * Le client choisit le processus de mise en relation :
 *  - Go        : il fixe le prix, les livreurs répondent « je suis partant » ;
 *  - Freelancer: il demande combien ça coûte, les livreurs proposent un devis (chat optionnel).
 */
export function ClientHome(props: {
  firstName: string
  loading: boolean
  counts: { awaiting: number; inProgress: number; done: number }
  hasDriverProfile: boolean
  onNavigate: (tab: string) => void
}) {
  const t = useT()
  const router = useRouter()
  const { firstName, loading, counts, hasDriverProfile, onNavigate } = props

  return (
    <div className="max-w-5xl space-y-9">
      <PageHeader
        eyebrow={t('home.clienthome.espace_client')}
        title={<>{t('home.clienthome.bonjour')}{firstName ? `, ${firstName}` : ''}</>}
        description={t('home.clienthome.de_quoi_avez_vous_besoin')}
      />

      <HomeSection title={t('home.clienthome.demander_une_livraison')}>
        <div className="grid gap-4 md:grid-cols-2">
          <ModeCard
            mode="go"
            title={t('client.newannouncementdialog.je_fixe_le_prix')}
            description={t('home.clienthome.vous_publiez_votre_annonce_avec')}
            cta={t('home.clienthome.publier_a_prix_fixe')}
            onClick={() => router.push('/send-parcel?mode=go')}
          />
          <ModeCard
            mode="freelancer"
            title={t('client.newannouncementdialog.combien_ca_coute')}
            description={t('home.clienthome.vous_decrivez_votre_besoin_sans')}
            cta={t('expedition.user.quoterequeststep.demander_des_devis')}
            onClick={() => router.push('/send-parcel?mode=freelancer')}
          />
        </div>
      </HomeSection>

      <HomeSection title={t('home.clienthome.a_suivre')}>
        <div className="grid gap-2">
          <TodoRow label={t('home.clienthome.annonces_en_attente_de_reponse')} count={counts.awaiting} loading={loading} onClick={() => onNavigate('reponses')}  index={0} />
          <TodoRow label={t('home.clienthome.livraisons_en_cours')} count={counts.inProgress} loading={loading} onClick={() => onNavigate('livraisons')}  index={1} />
          <TodoRow label={t('home.clienthome.livraisons_terminees')} count={counts.done} loading={loading} onClick={() => onNavigate('historique')}  index={2} />
        </div>
      </HomeSection>

      {!hasDriverProfile && (
        <OtherProfileBanner
          text={t('home.clienthome.vous_pouvez_aussi_livrer_des')}
          cta={t('home.clienthome.creer_mon_profil_livreur')}
          onClick={() => onNavigate('parametres')}
        />
      )}
    </div>
  )
}
