'use client'

import { Callout, Card } from '@/components/legal/parts'
import { useT } from '@/context/I18nContext'

export default function PrivacyContent() {
  const t = useT()
  return (
    <article className="max-w-none">
      <div className="mb-10 pb-6 border-b border-line">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-panel px-3 py-1 text-[12px] font-medium text-mute">
          <span className="size-1.5 animate-pulse rounded-full bg-accent"></span>
          {t('legal.privacy.content.beta_publiee_version_1_0')}
        </div>
        <h1 className="mb-3 font-serif text-[36px] leading-[1.05] tracking-[-0.01em] text-ink sm:text-[52px]">
          {t('app.politique_de_confidentialite')}
        </h1>
        <p className="text-base text-muted-foreground mb-1 italic">{t('legal.privacy.content.privacy_and_personal_data_protection')}</p>
        <p className="text-muted-foreground text-sm max-w-2xl">
          {t('legal.privacy.content.avis_transversal_applicable_aux_utilisateurs')}
        </p>
        <Callout>
          <strong>{t('legal.cgu.content.important')}</strong> {t('legal.cgu.content.ce_document_regit_une_version')}
        </Callout>
      </div>

      <div className="space-y-8">
        <Card title={t('legal.privacy.content.1_qui_sommes_nous')}>
          <div className="text-sm text-muted-foreground space-y-3">
            <p>{t('legal.privacy.content.le_responsable_du_traitement_de')} <strong>{t('legal.mentions_legales.content.yowyob_inc_ltd')}</strong>{t('legal.privacy.content.editeur_de_la_suite_de')} <a href="mailto:privacy@yowyob.com" className="text-accent-strong hover:underline">{t('legal.cookies.content.privacy_yowyob_com')}</a>.</p>
          </div>
        </Card>

        <Card title={t('legal.privacy.content.2_donnees_collectees')}>
          <div className="text-sm text-muted-foreground space-y-3">
            <p>{t('legal.privacy.content.selon_votre_usage_des_services')}</p>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li><strong>{t('legal.privacy.content.donnees_d_identification')}</strong> {t('legal.privacy.content.nom_prenom_numero_de_telephone')}</li>
              <li><strong>{t('legal.privacy.content.donnees_d_adresse')}</strong> {t('legal.privacy.content.adresse_physique_ville_region_pays')}</li>
              <li><strong>{t('legal.privacy.content.donnees_de_livraison')}</strong> {t('legal.privacy.content.informations_sur_les_colis_adresses')}</li>
              <li><strong>{t('legal.privacy.content.donnees_de_paiement')}</strong> {t('legal.privacy.content.references_de_transactions_aucune_donnee')}</li>
              <li><strong>{t('legal.privacy.content.donnees_de_geolocalisation')}</strong> {t('legal.privacy.content.position_gps_lors_de_l')}</li>
              <li><strong>{t('legal.privacy.content.donnees_techniques')}</strong> {t('legal.privacy.content.adresse_ip_type_de_navigateur')}</li>
              <li><strong>{t('legal.privacy.content.photos')}</strong> {t('legal.privacy.content.selfie_de_profil_photo_de')}</li>
            </ul>
          </div>
        </Card>

        <Card title={t('legal.privacy.content.3_finalites_du_traitement')}>
          <div className="text-sm text-muted-foreground space-y-3">
            <p>{t('legal.privacy.content.vos_donnees_sont_traitees_pour')}</p>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li>{t('legal.privacy.content.creation_et_gestion_de_votre')}</li>
              <li>{t('legal.privacy.content.traitement_et_suivi_des_expeditions')}</li>
              <li>{t('legal.privacy.content.mise_en_relation_entre_expediteurs')}</li>
              <li>{t('legal.privacy.content.gestion_des_paiements_et_facturation')}</li>
              <li>{t('legal.privacy.content.amelioration_de_nos_services_et')}</li>
              <li>{t('legal.privacy.content.communications_operationnelles_notifications_de_livraison')}</li>
              <li>{t('legal.privacy.content.respect_de_nos_obligations_legales')}</li>
              <li>{t('legal.privacy.content.prevention_de_la_fraude_et')}</li>
            </ul>
          </div>
        </Card>

        <Card title={t('legal.privacy.content.4_base_legale_du_traitement')}>
          <div className="text-sm text-muted-foreground space-y-3">
            <p>{t('legal.privacy.content.selon_les_cas_le_traitement')}</p>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li>{t('legal.privacy.content.l_execution_du_contrat_de')}</li>
              <li>{t('legal.privacy.content.votre_consentement_explicite_geolocalisation_cookies')}</li>
              <li>{t('legal.privacy.content.nos_obligations_legales_loi_camerounaise')}</li>
              <li>{t('legal.privacy.content.notre_interet_legitime_amelioration_des')}</li>
            </ul>
          </div>
        </Card>

        <Card title={t('legal.privacy.content.5_partage_de_vos_donnees')}>
          <div className="text-sm text-muted-foreground space-y-3">
            <p>{t('legal.privacy.content.vos_donnees_peuvent_etre_partagees')}</p>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li><strong>{t('legal.privacy.content.les_livreurs_go')}</strong> {t('legal.privacy.content.informations_necessaires_a_l_execution')}</li>
              <li><strong>{t('legal.privacy.content.les_agences_partenaires')}</strong> {t('legal.privacy.content.dans_le_cadre_de_la')}</li>
              <li><strong>{t('legal.privacy.content.les_prestataires_de_paiement')}</strong> {t('legal.privacy.content.pour_le_traitement_securise_des')}</li>
              <li><strong>{t('legal.privacy.content.les_autorites_competentes')}</strong> {t('legal.privacy.content.sur_requisition_judiciaire_ou_administrative')}</li>
            </ul>
            <p>{t('legal.privacy.content.nous_ne_vendons_pas_vos')}</p>
          </div>
        </Card>

        <Card title={t('legal.privacy.content.6_conservation_des_donnees')}>
          <div className="text-sm text-muted-foreground space-y-2">
            <p>{t('legal.privacy.content.vos_donnees_sont_conservees_pendant')}</p>
          </div>
        </Card>

        <Card title={t('legal.privacy.content.7_vos_droits')}>
          <div className="text-sm text-muted-foreground space-y-3">
            <p>{t('legal.privacy.content.conformement_a_la_loi_camerounaise')}</p>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li><strong>{t('legal.privacy.content.droit_d_acces')}</strong> {t('legal.privacy.content.obtenir_une_copie_de_vos')}</li>
              <li><strong>{t('legal.privacy.content.droit_de_rectification')}</strong> {t('legal.privacy.content.corriger_des_donnees_inexactes')}</li>
              <li><strong>{t('legal.privacy.content.droit_a_l_effacement')}</strong> {t('legal.privacy.content.demander_la_suppression_de_vos')}</li>
              <li><strong>{t('legal.privacy.content.droit_a_la_portabilite')}</strong> {t('legal.privacy.content.recevoir_vos_donnees_dans_un')}</li>
              <li><strong>{t('legal.privacy.content.droit_d_opposition')}</strong> {t('legal.privacy.content.vous_opposer_a_certains_traitements')}</li>
              <li><strong>{t('legal.privacy.content.droit_au_retrait_du_consentement')}</strong> {t('legal.privacy.content.a_tout_moment_pour_les')}</li>
            </ul>
            <p>{t('legal.privacy.content.pour_exercer_vos_droits')} <a href="mailto:privacy@yowyob.com" className="text-accent-strong hover:underline">{t('legal.cookies.content.privacy_yowyob_com')}</a></p>
          </div>
        </Card>

        <Card title={t('legal.privacy.content.8_securite_des_donnees')}>
          <div className="text-sm text-muted-foreground space-y-2">
            <p>{t('legal.privacy.content.tiibntick_met_en_uvre_des')}</p>
          </div>
        </Card>

        <Card title={t('legal.privacy.content.9_transferts_internationaux_de_donnees')}>
          <div className="text-sm text-muted-foreground space-y-2">
            <p>{t('legal.privacy.content.vos_donnees_peuvent_etre_transferees')}</p>
          </div>
        </Card>

        <Card title={t('legal.privacy.content.10_contact_et_reclamations')}>
          <div className="text-sm text-muted-foreground space-y-2">
            <p>{t('legal.privacy.content.pour_toute_question_relative_a')} <a href="mailto:privacy@yowyob.com" className="text-accent-strong hover:underline">{t('legal.cookies.content.privacy_yowyob_com')}</a>.</p>
            <p>{t('legal.privacy.content.vous_disposez_egalement_du_droit')}</p>
          </div>
        </Card>

        <div className="bg-accent-soft/50 border border-accent/25 rounded-xl p-5 text-sm text-muted-foreground">
          <p className="font-semibold text-foreground mb-1">{t('legal.privacy.content.reseaux_sociaux_yowyob_tiibntick')}</p>
          <div className="flex flex-wrap gap-3 mt-2">
            <a href="https://www.facebook.com/YowyobInc" target="_blank" rel="noopener noreferrer" className="text-accent-strong hover:underline">{t('legal.privacy.content.facebook')}</a>
            <a href="https://twitter.com/yowyob" target="_blank" rel="noopener noreferrer" className="text-accent-strong hover:underline">{t('legal.privacy.content.twitter_x')}</a>
            <a href="https://www.instagram.com/yowyob" target="_blank" rel="noopener noreferrer" className="text-accent-strong hover:underline">{t('legal.privacy.content.instagram')}</a>
          </div>
        </div>
      </div>
    </article>
  )
}
