'use client'

import { Callout, Card } from '@/components/legal/parts'
import { useT } from '@/context/I18nContext'

export default function CookiesContent() {
  const t = useT()
  return (
    <article className="max-w-none">
      <div className="mb-10 pb-6 border-b border-line">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-panel px-3 py-1 text-[12px] font-medium text-mute">
          <span className="size-1.5 animate-pulse rounded-full bg-accent"></span>
          {t('legal.cookies.content.beta_publiee_version_1_0')}
        </div>
        <h1 className="mb-3 font-serif text-[36px] leading-[1.05] tracking-[-0.01em] text-ink sm:text-[52px]">
          {t('legal.cookies.content.politique_de_cookies_traceurs_et')}
        </h1>
        <p className="text-base text-muted-foreground mb-1 italic">{t('legal.cookies.content.cookies_trackers_and_advertising_notice')}</p>
        <p className="text-muted-foreground text-sm max-w-2xl">
          {t('legal.cookies.content.technologies_web_mobiles_pwa_sdk')}
        </p>
        <Callout>
          <strong>{t('legal.cgu.content.important')}</strong> {t('legal.cgu.content.ce_document_regit_une_version')}
        </Callout>
      </div>

      <div className="space-y-8">
        <Card title={t('legal.cookies.content.1_qu_est_ce_qu')}>
          <div className="text-sm text-muted-foreground space-y-3">
            <p>{t('legal.cookies.content.un_cookie_est_un_petit')}</p>
          </div>
        </Card>

        <Card title={t('legal.cookies.content.2_types_de_cookies_utilises')}>
          <div className="text-sm text-muted-foreground space-y-4">
            <div className="bg-muted rounded-xl p-4 border border-border">
              <h3 className="font-semibold text-foreground mb-2">{t('legal.cookies.content.cookies_strictement_necessaires')}</h3>
              <p>{t('legal.cookies.content.indispensables_au_fonctionnement_des_plateformes')}</p>
            </div>
            <div className="bg-muted rounded-xl p-4 border border-border">
              <h3 className="font-semibold text-foreground mb-2">{t('legal.cookies.content.cookies_de_performance_et_d')}</h3>
              <p>{t('legal.cookies.content.permettent_de_mesurer_l_audience')}</p>
            </div>
            <div className="bg-muted rounded-xl p-4 border border-border">
              <h3 className="font-semibold text-foreground mb-2">{t('legal.cookies.content.cookies_de_fonctionnalite')}</h3>
              <p>{t('legal.cookies.content.permettent_de_memoriser_vos_preferences')}</p>
            </div>
            <div className="bg-muted rounded-xl p-4 border border-border">
              <h3 className="font-semibold text-foreground mb-2">{t('legal.cookies.content.cookies_publicitaires')}</h3>
              <p>{t('legal.cookies.content.permettent_d_afficher_des_publicites')}</p>
            </div>
          </div>
        </Card>

        <Card title={t('legal.cookies.content.3_stockage_local_et_technologies')}>
          <div className="text-sm text-muted-foreground space-y-3">
            <p>{t('legal.cookies.content.en_complement_des_cookies_tiibntick')}</p>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li><strong>{t('legal.cookies.content.localstorage_sessionstorage')}</strong> {t('legal.cookies.content.stockage_de_donnees_de_session')}</li>
              <li><strong>{t('legal.cookies.content.service_workers_pwa')}</strong> {t('legal.cookies.content.mise_en_cache_pour_le')}</li>
              <li><strong>{t('legal.cookies.content.sdk_mobiles')}</strong> {t('legal.cookies.content.collecte_de_donnees_d_usage')}</li>
              <li><strong>{t('legal.cookies.content.pixels_de_suivi')}</strong> {t('legal.cookies.content.mesure_des_conversions_et_performance')}</li>
            </ul>
          </div>
        </Card>

        <Card title={t('legal.cookies.content.4_publicites_et_contenus_sponsorises')}>
          <div className="text-sm text-muted-foreground space-y-3">
            <p>{t('legal.cookies.content.tiibntick_peut_afficher_des_contenus')}</p>
            <p>{t('legal.cookies.content.vous_pouvez_gerer_vos_preferences')}</p>
          </div>
        </Card>

        <Card title={t('legal.cookies.content.5_duree_de_conservation_des')}>
          <div className="text-sm text-muted-foreground space-y-2">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-primary/10">
                    <th className="text-left p-2.5 font-semibold text-foreground/90 border border-line">{t('support.supporthub.type')}</th>
                    <th className="text-left p-2.5 font-semibold text-foreground/90 border border-line">{t('legal.cookies.content.duree_maximale')}</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { type: t('legal.cookies.row_session'), duree: t('legal.cookies.dur_session') },
                    { type: t('legal.cookies.row_auth'), duree: t('legal.cookies.dur_auth') },
                    { type: t('legal.cookies.row_prefs'), duree: t('legal.cookies.dur_prefs') },
                    { type: t('legal.cookies.row_analytics'), duree: t('legal.cookies.dur_analytics') },
                    { type: t('legal.cookies.row_ads'), duree: t('legal.cookies.dur_ads') },
                  ].map((row) => (
                    <tr key={row.type} className="hover:bg-muted">
                      <td className="p-2.5 border border-border">{row.type}</td>
                      <td className="p-2.5 border border-border">{row.duree}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Card>

        <Card title={t('legal.cookies.content.6_gerer_vos_preferences_cookies')}>
          <div className="text-sm text-muted-foreground space-y-3">
            <p>{t('legal.cookies.content.vous_pouvez_a_tout_moment')}</p>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li><strong>{t('legal.cookies.content.via_notre_panneau_de_gestion')}</strong> {t('legal.cookies.content.accessible_depuis_le_lien_preferences')}</li>
              <li><strong>{t('legal.cookies.content.via_les_parametres_de_votre')}</strong> {t('legal.cookies.content.vous_pouvez_configurer_bloquer_ou')}</li>
              <li><strong>{t('legal.cookies.content.via_les_plateformes_publicitaires')}</strong> {t('legal.cookies.content.certains_partenaires_offrent_des_outils')}</li>
            </ul>
            <p className="text-orange-700 bg-primary/10 rounded-lg p-3 border border-line">
              {t('legal.cookies.content.la_desactivation_des_cookies_strictement')}
            </p>
          </div>
        </Card>

        <Card title={t('legal.cookies.content.7_contact')}>
          <div className="text-sm text-muted-foreground space-y-2">
            <p>{t('legal.cookies.content.pour_toute_question_relative_a')} <a href="mailto:privacy@yowyob.com" className="text-accent-strong hover:underline">{t('legal.cookies.content.privacy_yowyob_com')}</a></p>
          </div>
        </Card>

        <div className="bg-accent-soft/50 border border-accent/25 rounded-xl p-5 text-sm text-muted-foreground">
          <p className="font-semibold text-foreground mb-1">{t('legal.cgu.content.version_et_mises_a_jour')}</p>
          <p>{t('legal.cookies.content.document_tbt_legal_cookies_ads')}</p>
        </div>
      </div>
    </article>
  )
}
