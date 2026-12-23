'use client'

import { Callout, Card, Section } from '@/components/legal/parts'
import { useT } from '@/context/I18nContext'


export default function CguContent() {
  const t = useT()
  return (
    <article className="max-w-none">
      <div className="mb-10 pb-6 border-b border-line">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-panel px-3 py-1 text-[12px] font-medium text-mute">
          <span className="size-1.5 animate-pulse rounded-full bg-accent"></span>
          {t('legal.cgu.content.beta_publiee_version_1_0')}
        </div>
        <h1 className="mb-3 font-serif text-[36px] leading-[1.05] tracking-[-0.01em] text-ink sm:text-[52px]">
          {t('legal.cgu.content.conditions_generales_d_utilisation_et')}
        </h1>
        <p className="text-base text-muted-foreground mb-1"><span className="italic">{t('legal.cgu.content.terms_of_use_and_services')}</span></p>
        <p className="text-muted-foreground text-sm max-w-2xl">
          {t('legal.cgu.content.conditions_transversales_applicables_a_l')}
        </p>
        <Callout>
          <strong>{t('legal.cgu.content.important')}</strong> {t('legal.cgu.content.ce_document_regit_une_version')}
        </Callout>
      </div>

      <div className="space-y-8">
        <Card title={t('legal.cgu.content.1_objet_et_champ_d')}>
          <div className="text-sm text-muted-foreground space-y-3">
            <p>{t('legal.cgu.content.les_presentes_conditions_generales_d')}</p>
            <p>{t('legal.cgu.content.en_accedant_a_nos_services')}</p>
            <p>{t('legal.cgu.content.tiibntick_est_une_plateforme_logistique')}</p>
          </div>
        </Card>

        <Card title={t('legal.cgu.content.2_descriptions_des_services')}>
          <div className="text-sm text-muted-foreground space-y-3">
            <Section title={t('legal.cgu.content.2_1_tiibntick_link')}>
              <p>{t('legal.cgu.content.portail_public_permettant_la_creation')} <a href="https://tiibntick.yowyob.com/en" target="_blank" rel="noopener noreferrer" className="text-accent-strong hover:underline">{t('legal.cgu.content.tiibntick_yowyob_com')}</a>.</p>
            </Section>
            <Section title={t('legal.cgu.content.2_2_tiibntick_go')}>
              <p>{t('legal.cgu.content.place_de_marche_des_opportunites')} <a href="https://tiigo-dev.yowyob.com/" target="_blank" rel="noopener noreferrer" className="text-accent-strong hover:underline">{t('legal.cgu.content.tiibntick_go_yowyob_com')}</a>.</p>
            </Section>
            <Section title={t('legal.cgu.content.2_3_tiibntick_agency')}>
              <p>{t('legal.cgu.content.tableau_de_bord_destine_aux')} <a href="https://tiiagency-dev.yowyob.com/" target="_blank" rel="noopener noreferrer" className="text-accent-strong hover:underline">{t('legal.cgu.content.tiibntick_agency_yowyob_com')}</a>.</p>
            </Section>
            <Section title={t('legal.cgu.content.2_4_tiibntick_market')}>
              <p>{t('legal.cgu.content.module_de_commerce_et_de')} <a href="https://tiimarket-dev.yowyob.com/en" target="_blank" rel="noopener noreferrer" className="text-accent-strong hover:underline">{t('legal.cgu.content.tiibntick_market_yowyob_com')}</a>.</p>
            </Section>
            <Section title={t('legal.cgu.content.2_5_tiibntick_point')}>
              <p>{t('legal.cgu.content.reseau_de_relais_depots_et')} <a href="https://tiipoint-dev.yowyob.com/" target="_blank" rel="noopener noreferrer" className="text-accent-strong hover:underline">{t('legal.cgu.content.tiibntick_point_yowyob_com')}</a>.</p>
            </Section>
          </div>
        </Card>

        <Card title={t('legal.cgu.content.3_inscription_et_compte_utilisateur')}>
          <div className="text-sm text-muted-foreground space-y-3">
            <p>{t('legal.cgu.content.l_acces_a_certains_services')}</p>
            <p>{t('legal.cgu.content.vous_etes_responsable_de_la')}</p>
            <p>{t('legal.cgu.content.tiibntick_se_reserve_le_droit')}</p>
          </div>
        </Card>

        <Card title={t('legal.cgu.content.4_obligations_des_utilisateurs')}>
          <div className="text-sm text-muted-foreground space-y-3">
            <p>{t('legal.cgu.content.en_utilisant_nos_services_vous')}</p>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li>{t('legal.cgu.content.ne_pas_envoyer_de_colis')}</li>
              <li>{t('legal.cgu.content.declarer_la_valeur_reelle_et')}</li>
              <li>{t('legal.cgu.content.respecter_les_droits_de_tiers')}</li>
              <li>{t('legal.cgu.content.ne_pas_tenter_d_acceder')}</li>
              <li>{t('legal.cgu.content.respecter_les_autres_utilisateurs_et')}</li>
            </ul>
          </div>
        </Card>

        <Card title={t('legal.cgu.content.5_responsabilites_de_tiibntick')}>
          <div className="text-sm text-muted-foreground space-y-3">
            <p>{t('legal.cgu.content.tiibntick_met_tout_en_uvre')}</p>
            <p>{t('legal.cgu.content.tiibntick_n_est_pas_responsable')}</p>
            <p>{t('legal.cgu.content.en_cas_de_perte_ou')}</p>
          </div>
        </Card>

        <Card title={t('legal.cgu.content.6_tarifs_et_paiements')}>
          <div className="text-sm text-muted-foreground space-y-3">
            <p>{t('legal.cgu.content.les_tarifs_applicables_aux_services')}</p>
            <p>{t('legal.cgu.content.les_paiements_s_effectuent_via')}</p>
            <p>{t('legal.cgu.content.les_prix_sont_exprimes_en')}</p>
          </div>
        </Card>

        <Card title={t('legal.cgu.content.7_propriete_intellectuelle')}>
          <div className="text-sm text-muted-foreground space-y-3">
            <p>{t('legal.cgu.content.l_ensemble_des_elements_constituant')}</p>
            <p>{t('legal.cgu.content.toute_reproduction_representation_modification_ou')}</p>
          </div>
        </Card>

        <Card title={t('legal.cgu.content.8_donnees_personnelles')}>
          <div className="text-sm text-muted-foreground space-y-2">
            <p>{t('legal.cgu.content.le_traitement_de_vos_donnees')} <a href="/legal/privacy" className="text-accent-strong hover:underline font-medium">{t('app.politique_de_confidentialite')}</a>{t('legal.cgu.content.document_tbt_legal_privacy_enfr')}</p>
          </div>
        </Card>

        <Card title={t('legal.cgu.content.9_modification_des_cgu')}>
          <div className="text-sm text-muted-foreground space-y-2">
            <p>{t('legal.cgu.content.tiibntick_se_reserve_le_droit_2')}</p>
          </div>
        </Card>

        <Card title={t('legal.cgu.content.10_droit_applicable_et_litiges')}>
          <div className="text-sm text-muted-foreground space-y-2">
            <p>{t('legal.cgu.content.les_presentes_cgu_sont_regies')}</p>
            <p>{t('legal.cgu.content.en_cas_de_litige_les')}</p>
            <p>{t('legal.cgu.content.contact')} <a href="mailto:legal@yowyob.com" className="text-accent-strong hover:underline">{t('legal.cgu.content.legal_yowyob_com')}</a></p>
          </div>
        </Card>

        <div className="bg-accent-soft/50 border border-accent/25 rounded-xl p-5 text-sm text-muted-foreground">
          <p className="font-semibold text-foreground mb-1">{t('legal.cgu.content.version_et_mises_a_jour')}</p>
          <p>{t('legal.cgu.content.document_tbt_legal_tou_enfr')}</p>
        </div>
      </div>
    </article>
  )
}
