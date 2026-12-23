'use client'

import { Card } from '@/components/legal/parts'
import { useT } from '@/context/I18nContext'
export default function MentionsLegalesContent() {
  const t = useT()
  return (
    <article className="max-w-none">
      <div className="mb-10 pb-6 border-b border-line">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-panel px-3 py-1 text-[12px] font-medium text-mute">
          <span className="size-1.5 animate-pulse rounded-full bg-accent"></span>
          {t('legal.mentions_legales.content.beta_publiee_version_1_0')}
        </div>
        <h1 className="mb-3 font-serif text-[36px] leading-[1.05] tracking-[-0.01em] text-ink sm:text-[52px]">
          {t('app.mentions_legales')}
        </h1>
        <p className="text-muted-foreground text-base max-w-2xl">
          {t('legal.mentions_legales.content.informations_legales_relatives_a_l')}
        </p>
      </div>

      <section className="space-y-8">
        <Card title={t('legal.mentions_legales.content.editeur_de_la_plateforme')}>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3 text-sm">
            <div><dt className="font-semibold text-foreground/90">{t('legal.mentions_legales.content.denomination_sociale')}</dt><dd className="text-muted-foreground">{t('legal.mentions_legales.content.yowyob_inc_ltd')}</dd></div>
            <div><dt className="font-semibold text-foreground/90">{t('legal.mentions_legales.content.marque_commerciale')}</dt><dd className="text-muted-foreground">TiiBnTick</dd></div>
            <div><dt className="font-semibold text-foreground/90">{t('legal.mentions_legales.content.forme_juridique')}</dt><dd className="text-muted-foreground">{t('legal.mentions_legales.content.societe_privee_a_responsabilite_limitee')}</dd></div>
            <div><dt className="font-semibold text-foreground/90">{t('legal.mentions_legales.content.statut_operationnel')}</dt><dd className="text-muted-foreground">{t('legal.mentions_legales.content.beta_publiee')}</dd></div>
            <div><dt className="font-semibold text-foreground/90">{t('legal.mentions_legales.content.email_de_contact')}</dt><dd className="text-muted-foreground"><a href="mailto:contact@tiibntick.com" className="text-accent-strong hover:underline">{t('app.contact_tiibntick_com')}</a></dd></div>
            <div><dt className="font-semibold text-foreground/90">{t('legal.mentions_legales.content.email_legal')}</dt><dd className="text-muted-foreground"><a href="mailto:legal@yowyob.com" className="text-accent-strong hover:underline">{t('legal.cgu.content.legal_yowyob_com')}</a></dd></div>
          </dl>
        </Card>

        <Card title={t('legal.mentions_legales.content.plateformes_tiibntick')}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-primary/10">
                  <th className="text-left p-3 font-semibold text-foreground/90 border border-line rounded-tl-lg">{t('app.plateforme')}</th>
                  <th className="text-left p-3 font-semibold text-foreground/90 border border-line">{t('legal.mentions_legales.content.adresse')}</th>
                  <th className="text-left p-3 font-semibold text-foreground/90 border border-line rounded-tr-lg">{t('legal.mentions_legales.content.fonction')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {[
                  { name: 'TiiBnTick Link', url: 'https://tiibntick.yowyob.com/en', fn: t('legal.mentions_legales.fn_link') },
                  { name: 'TiiBnTick Go', url: 'https://tiigo-dev.yowyob.com/', fn: t('legal.mentions_legales.fn_go') },
                  { name: 'TiiBnTick Agency', url: 'https://tiiagency-dev.yowyob.com/', fn: t('legal.mentions_legales.fn_agency') },
                  { name: 'TiiBnTick Market', url: 'https://tiimarket-dev.yowyob.com/en', fn: t('legal.mentions_legales.fn_market') },
                  { name: 'TiiBnTick Point', url: 'https://tiipoint-dev.yowyob.com/', fn: t('legal.mentions_legales.fn_point') },
                  { name: 'TiiBnTick Core', url: 'https://tiibntick-core.yowyob.com/', fn: t('legal.mentions_legales.fn_core') },
                  { name: 'API TiiBnTick', url: 'https://tiibntick-api.yowyob.com/', fn: t('legal.mentions_legales.fn_api') },
                ].map((p) => (
                  <tr key={p.name} className="hover:bg-muted">
                    <td className="p-3 font-medium text-foreground border border-border">{p.name}</td>
                    <td className="p-3 border border-border">
                      <a href={p.url} target="_blank" rel="noopener noreferrer" className="text-accent-strong hover:underline text-xs break-all">{p.url}</a>
                    </td>
                    <td className="p-3 text-muted-foreground border border-border">{p.fn}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title={t('legal.mentions_legales.content.directeur_de_la_publication')}>
          <p className="text-muted-foreground text-sm">
            {t('legal.mentions_legales.content.le_directeur_de_la_publication')} <a href="mailto:legal@yowyob.com" className="text-accent-strong hover:underline">{t('legal.cgu.content.legal_yowyob_com')}</a>.
          </p>
        </Card>

        <Card title={t('legal.mentions_legales.content.hebergement')}>
          <p className="text-muted-foreground text-sm">
            {t('legal.mentions_legales.content.les_plateformes_tiibntick_sont_hebergees')} <a href="mailto:tech@yowyob.com" className="text-accent-strong hover:underline">{t('legal.mentions_legales.content.tech_yowyob_com')}</a>.
          </p>
        </Card>

        <Card title={t('legal.mentions_legales.content.propriete_intellectuelle')}>
          <p className="text-muted-foreground text-sm">
            {t('legal.mentions_legales.content.l_ensemble_des_contenus_textes')}
          </p>
          <p className="text-muted-foreground text-sm mt-3">
            {t('legal.mentions_legales.content.la_marque')} <strong>TiiBnTick</strong> {t('legal.mentions_legales.content.et_le_logo_associe_sont')}
          </p>
        </Card>

        <Card title={t('legal.mentions_legales.content.droit_applicable_et_juridiction')}>
          <p className="text-muted-foreground text-sm">
            {t('legal.mentions_legales.content.ces_mentions_legales_sont_regies')}
          </p>
        </Card>

        <div className="bg-accent-soft/50 border border-accent/25 rounded-xl p-5 text-sm text-muted-foreground mt-8">
          <p className="font-semibold text-foreground mb-1">{t('legal.mentions_legales.content.note_d_information')}</p>
          <p>{t('legal.mentions_legales.content.ces_mentions_legales_peuvent_etre')}</p>
        </div>
      </section>
    </article>
  )
}

