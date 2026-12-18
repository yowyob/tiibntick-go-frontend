'use client'

import { AlertTriangle, ArrowRight, BadgeCheck, Clock, FileUp, Gavel, HandCoins, Link2, MessageSquare, Search, UserCheck } from 'lucide-react'
import Link from 'next/link'

import { buttonVariants } from '@/components/ui/button'
import { useT } from '@/context/I18nContext'
import { cn } from '@/lib/utils'
import { Block, Chat, Column, CompareTable, Concepts, Note, Steps, Tags } from './parts'

/** « Asymétrie d'information » : qui connaît le prix, comment le marché se forme, qui décide — Go face à Freelancer. */
export function Asymmetry() {
  const t = useT()
  const em = (k: string) => <em>{t(k)}</em>
  return (
    <>
      <Block
        id="asymetrie"
        badge={t('app.c_ur_du_modele_tiibntick')}
        title={t('app.l_asymetrie_d_information_expliquee')}
        intro={<>{t('app.sur_une_marketplace_de_livraison')} <strong>{t('app.qui_connait_le_prix_et')}</strong> {t('app.tiibntick_propose_deux_modes_complementaires')} <strong>{t('app.go')}</strong> {t('app.et')} <strong>{t('expedition.user.quoterequeststep.freelancer')}</strong> {t('app.selon_que_le_client_fixe')}</>}
      >
        <Concepts items={[
          { icon: Search, title: t('app.qui_detient_l_info_prix'), text: t('app.en_go_le_client_publie') },
          { icon: HandCoins, title: t('app.comment_se_forme_le_marche'), text: t('app.go_marche_a_prix_affiche') },
          { icon: UserCheck, title: t('app.qui_decide_l_assignation'), text: t('app.dans_les_deux_cas_le') },
        ]} />

        <div className="grid gap-6 lg:grid-cols-2">
          <Column tone="info" tag={t('app.tiibntick_go')} caption={t('app.prix_fixe_fixed')} title={t('app.le_client_dit_le_prix')} lead={t('app.j_ai_besoin_d_un')} text={t('app.ideal_quand_le_tarif_est')}>
            <Steps tone="info" steps={[
              { title: t('app.publication'), text: t('app.le_client_cree_l_expedition') },
              { title: t('app.candidatures'), text: t('app.les_livreurs_interesses_repondent_simplement') },
              { title: t('app.choix'), text: t('app.le_client_selectionne_le_meilleur') },
              { title: t('app.livraison'), text: t('app.la_mission_est_assignee_le') },
            ]} />
            <Note tone="info" icon={BadgeCheck} title={t('app.information_cote_livreur')}>
              {t('app.le_prix_est')} {em('app.connu_des_le_depart')}{t('app.l_incertitude_porte_sur_la')}
            </Note>
          </Column>
          <Column tone="accent" tag={t('app.tiibntick_freelancer')} caption={t('app.devis_quote')} title={t('app.les_livreurs_proposent_le_prix')} lead={t('app.j_ai_besoin_d_un_2')} text={t('app.ideal_pour_des_courses_atypiques')}>
            <Steps tone="accent" steps={[
              { title: t('app.demande_de_devis'), text: t('app.le_client_publie_le_besoin') },
              { title: t('app.offres'), text: t('app.chaque_livreur_repond_je_le') },
              { title: t('app.comparaison_chat'), text: t('app.le_client_compare_les_offres') },
              { title: t('app.accord_livraison'), text: t('app.l_offre_choisie_fige_le') },
            ]} />
            <Note tone="accent" icon={MessageSquare} title={t('app.information_cote_client')}>
              {t('app.le_prix_est')} {em('app.decouvert')} {t('app.grace_aux_offres_l_incertitude')}
            </Note>
          </Column>
        </div>
      </Block>

      <Block id="comparer" tinted badge={t('app.vue_d_ensemble')} title={t('app.go_ou_freelancer_que_choisir')} intro={t('app.meme_plateforme_meme_suivi_de')}>
        <CompareTable
          head={[t('app.critere'), t('app.go'), t('expedition.user.quoterequeststep.freelancer')]}
          tones={['info', 'accent']}
          rows={[
            [t('app.prix_a_la_publication'), t('app.fixe_par_le_client_la'), t('app.absent_combien_cela_coute')],
            [t('app.reponse_du_livreur'), t('landing.explain.go_reply'), t('app.offre_chiffree_x_fcfa')],
            [t('app.negociation'), t('landing.explain.no'), t('landing.explain.chat_optional')],
            [t('app.choix_du_client'), t('app.meilleur_profil_parmi_les_partants'), t('app.meilleure_offre_prix_profil')],
            [t('app.quand_payer_figer_le_tarif'), t('app.des_la_creation_de_l'), t('app.apres_acceptation_d_une_offre')],
            [t('landing.explain.use_case'), t('app.courses_standard_delai_court'), t('landing.explain.free_use')],
          ]}
        />
        <div className="flex flex-wrap gap-3">
          <Link href="/send-parcel?mode=go" className={buttonVariants({ size: 'lg' })}>{t('app.envoyer_en_mode_go')}<ArrowRight /></Link>
          <Link href="/send-parcel?mode=freelancer" className={buttonVariants({ variant: 'outline', size: 'lg' })}>{t('app.demander_un_devis_client')}</Link>
          <Link href="/register?role=freelancer" className={buttonVariants({ variant: 'ghost', size: 'lg' })}>{t('app.devenir_livreur_freelancer')}</Link>
        </div>
      </Block>

      <Block badge={t('app.vue_d_ensemble')} title={t('app.en_pratique_deux_conversations')} intro={t('app.l_asymetrie_se_lit_dans')}>
        <div className="grid gap-6 lg:grid-cols-2">
          <Chat tag={t('app.scenario_go')} tone="info" lines={[
            { side: 'left', who: t('admin.client'), text: <>{t('app.j_ai_besoin_d_une')} <strong>{t('app.2_500_fcfa')}</strong>.</> },
            { side: 'right', who: t('admin.livreur'), text: t('app.je_suis_partant_profil_verifie') },
            { side: 'left', who: t('admin.client'), text: t('app.je_vous_assigne_la_livraison') },
          ]} />
          <Chat tag={t('app.scenario_freelancer')} tone="accent" lines={[
            { side: 'left', who: t('admin.client'), text: <>{t('app.colis_fragile_bastos_mvan')} <strong>{t('app.combien_cela_coute')}</strong></> },
            { side: 'right', who: t('app.livreur_a'), text: <>{t('app.je_le_fais_a')} <strong>{t('app.3_200_fcfa')}</strong>{t('app.recuperation_sous_20_min')}</> },
            { side: 'right', who: t('app.livreur_b'), text: <>{t('app.offre')} <strong>{t('app.2_800_fcfa')}</strong>{t('app.on_peut_discuter')}</> },
            { side: 'left', who: t('admin.client'), text: t('app.j_accepte_l_offre_a') },
          ]} />
        </div>
      </Block>
    </>
  )
}

/** « Incidents et litiges » : ce que couvrent un signalement de terrain et une réclamation médiée. */
export function Disputes() {
  const t = useT()
  return (
    <Block
      id="confiance"
      tinted
      badge={t('app.confiance_resolution')}
      title={t('app.incidents_operationnels_litiges_formels')}
      intro={<>{t('app.une_livraison_peut_rencontrer_un')}<strong>{t('app.incident')}</strong> {t('app.signalement_terrain_et_le')} <strong>{t('app.litige_dispute')}</strong> {t('app.reclamation_mediee_preuves_delais_sla')}</>}
    >
      <Concepts items={[
        { icon: AlertTriangle, title: t('app.incident_terrain'), text: t('app.le_livreur_signale_un_probleme') },
        { icon: Gavel, title: t('app.litige_reclamation'), text: t('app.client_ou_freelancer_ouvre_une') },
        { icon: Link2, title: t('app.tracabilite'), text: t('app.timeline_d_evenements_pieces_jointes') },
      ]} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Column tone="warn" tag={t('app.incident_2')} caption={t('app.signale_par_le_livreur_go')} title={t('app.que_se_passe_t_il')} lead={t('app.documenter_l_imprevu_sans_attendre')} text={<>{t('app.depuis_le_hub_support_le')} <strong>{t('app.mission')}</strong>{t('app.precise_le_type_la_description')}</>}>
          <Steps tone="warn" steps={[
            { title: t('app.detection'), text: t('app.probleme_terrain_panne_gps_perdu') },
            { title: t('app.signalement'), text: t('app.creation_d_un_incident_lie') },
            { title: t('app.preuves_timeline'), text: t('app.photos_fichiers_joints_journal_d') },
            { title: t('app.resolution_escalade'), text: t('app.tentatives_auto_sla_escalade_si') },
          ]} />
          <Tags items={[t('landing.explain.tag_gps'), t('app.panne_vehicule'), t('app.colis_endommage_2'), t('landing.explain.tag_abandon'), t('landing.explain.tag_traffic'), t('app.fraude_geoloc')]} />
          <Note tone="warn" icon={Clock} title={t('app.qui_peut_ouvrir_un_incident')}>
            {t('app.principalement_le')} <strong>{t('app.livreur')}</strong> {t('app.pendant_ou_autour_d_une')}
          </Note>
        </Column>
        <Column tone="accent" tag={t('app.litige_dispute_2')} caption={t('app.client_ou_freelancer_mediation')} title={t('app.comment_contester_une_livraison')} lead={t('app.ouvrir_une_reclamation_structuree_avec')} text={<>{t('app.le_demandeur_claimant_designe_le')} <strong>{t('app.mission_go')}</strong> {t('app.ou')} <strong>{t('app.freelancer_claim')}</strong>.</>}>
          <Steps tone="accent" steps={[
            { title: t('app.ouverture'), text: t('app.cause_perdu_endommage_retard_fraude') },
            { title: t('app.preuves'), text: t('app.upload_de_fichiers_photos_verification') },
            { title: t('app.echanges'), text: t('app.commentaires_delai_de_reponse_sla') },
            { title: t('app.cloture'), text: t('app.resolution_ou_retrait_volontaire_du') },
          ]} />
          <Tags items={[t('app.colis_perdu'), t('app.endommage'), t('landing.explain.tag_late'), t('app.non_livraison'), t('landing.explain.tag_fraud'), t('expedition.go.paiement')]} />
          <Note tone="accent" icon={FileUp} title={t('app.preuves_mediation')}>{t('app.chaque_partie_peut_joindre_des')}</Note>
        </Column>
      </div>

      <CompareTable
        head={[t('app.critere'), t('app.incident_2'), t('app.litige_dispute_3')]}
        tones={['warn', 'accent']}
        rows={[
          [t('landing.explain.when'), t('app.pendant_autour_de_la_mission'), t('app.apres_un_probleme_non_resolu')],
          [t('landing.explain.initiator'), t('landing.explain.initiator_incident'), t('landing.explain.initiator_dispute')],
          [t('landing.explain.subject'), t('app.securiser_la_course_tracer_l'), t('app.trancher_une_reclamation_entre_parties')],
          [t('app.contenu_cle'), t('app.type_operationnel_gps_colis_touches'), t('app.cause_priorite_defendeur_mission_tracking')],
          [t('landing.explain.proofs'), t('app.pieces_timeline_blockchain_incident'), t('app.preuves_commentaires_verification_mediateur')],
          [t('landing.explain.outcome'), t('app.resolu_cloture_escalade'), t('app.resolu_rejete_ou_retire_par')],
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Chat tag={t('app.exemple_incident')} tone="warn" lines={[
          { side: 'left', who: t('admin.livreur'), text: <>{t('app.crevaison_sur_la_route_de')} <strong>{t('app.incident_vehicule')}</strong>.</> },
          { side: 'right', who: t('app.plateforme'), text: t('app.incident_enregistre_ajoutez_une_photo') },
          { side: 'left', who: t('admin.livreur'), text: t('app.preuve_jointe_je_reprends_la') },
        ]} />
        <Chat tag={t('app.exemple_litige')} tone="accent" lines={[
          { side: 'left', who: t('admin.client'), text: <>{t('app.colis_recu_endommage_j_ouvre')} <strong>{t('app.colis_endommage')}</strong> {t('app.contre_le_livreur')}</> },
          { side: 'right', who: t('app.mediation'), text: t('app.deposez_photos_du_colis_et') },
          { side: 'left', who: t('admin.client'), text: t('app.preuves_envoyees_j_attends_la') },
        ]} />
      </div>

      <div className="flex flex-wrap gap-3">
        <Link href="/login" className={buttonVariants({ size: 'lg' })}>{t('app.acceder_au_support_connexion')}<ArrowRight /></Link>
        <a href="#asymetrie" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }))}>{t('app.revoir_go_vs_freelancer')}</a>
      </div>
    </Block>
  )
}
