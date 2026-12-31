"use client";

import { translate, lazyValue } from '@/lib/i18n/global'
import { useT } from '@/context/I18nContext'
import React, { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Reveal, Stagger, StaggerItem, ScrollProgress } from "@/components/motion/primitives";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { Brand } from "@/components/ui/brand";
import { cn } from "@/lib/utils";
import {
  ArrowLeft,
  Check,
  Zap,
  Package,
  Infinity,
  Star,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { appLocale } from '@/lib/formatDate'

interface PlanCard {
  name: string;
  tagline: string;
  price: number;
  badge?: string;
  highlight: boolean;
  quota: string;
  commissionPercent: number;
  netPercent: number;
  features: string[];
  icon: React.ReactNode;
}

/* ── Freelancer — SubscriptionType.java ─────────────────
   FREE(5, 30%) | STANDARD(30, 20%) | ADVANCE(-1, 10%)   */
const freelancerPlans: PlanCard[] = lazyValue(() => ([
  {
    name: "FREE",
    tagline: translate('abonnements.demarrez_sans_engagement'),
    price: 0,
    highlight: false,
    quota: translate('abonnements.plan_5_livraisons_mois'),
    commissionPercent: 30,
    netPercent: 70,
    icon: <Package className="w-5 h-5" />,
    features: [
      translate('abonnements.5_livraisons_par_periode'),
      translate('abonnements.plan_commission_tiibntick_30'),
      translate('abonnements.vous_conservez_70_du_montant'),
      translate('abonnements.plan_support_client_par_email'),
      translate('abonnements.plan_historique_30_jours'),
    ],
  },
  {
    name: "STANDARD",
    tagline: translate('abonnements.pour_les_livreurs_actifs'),
    price: 8000,
    badge: translate('abonnements.recommande'),
    highlight: true,
    quota: translate('abonnements.plan_30_livraisons_mois'),
    commissionPercent: 20,
    netPercent: 80,
    icon: <TrendingUp className="w-5 h-5" />,
    features: [
      translate('abonnements.30_livraisons_par_periode'),
      translate('abonnements.plan_commission_tiibntick_20'),
      translate('abonnements.vous_conservez_80_du_montant'),
      translate('abonnements.plan_tableau_de_bord_livreur'),
      translate('abonnements.suivi_des_quotas_en_temps'),
      translate('abonnements.plan_support_prioritaire'),
    ],
  },
  {
    name: "ADVANCE",
    tagline: translate('abonnements.pour_les_pros_de_la'),
    price: 15000,
    highlight: false,
    quota: translate('abonnements.livraisons_illimitees'),
    commissionPercent: 10,
    netPercent: 90,
    icon: <Infinity className="w-5 h-5" />,
    features: [
      translate('abonnements.livraisons_illimitees'),
      translate('abonnements.plan_commission_tiibntick_10'),
      translate('abonnements.vous_conservez_90_du_montant'),
      translate('abonnements.tableau_de_bord_avance'),
      translate('abonnements.assurance_colis_incluse'),
      translate('abonnements.statistiques_completes'),
      translate('abonnements.support_dedie_24_7'),
    ],
  },
]));

/* ── Point Relais — RelayPointSubscriptionType.java ─────
   BASIC(50, 15%) | STANDARD(200, 10%) | PREMIUM(-1, 5%) */
const relayPointPlans: PlanCard[] = lazyValue(() => ([
  {
    name: "BASIC",
    tagline: translate('abonnements.ideal_pour_debuter'),
    price: 5000,
    highlight: false,
    quota: translate('abonnements.50_depots_mois'),
    commissionPercent: 15,
    netPercent: 85,
    icon: <Package className="w-5 h-5" />,
    features: [
      translate('abonnements.50_depots_de_colis_periode'),
      translate('abonnements.plan_commission_tiibntick_15'),
      translate('abonnements.vous_conservez_85_du_montant'),
      translate('abonnements.plan_gestion_de_stock_de_base'),
      translate('abonnements.plan_support_par_email'),
    ],
  },
  {
    name: "STANDARD",
    tagline: translate('abonnements.pour_les_points_actifs'),
    price: 12000,
    badge: translate('abonnements.populaire'),
    highlight: true,
    quota: translate('abonnements.200_depots_mois'),
    commissionPercent: 10,
    netPercent: 90,
    icon: <ShieldCheck className="w-5 h-5" />,
    features: [
      translate('abonnements.200_depots_de_colis_periode'),
      translate('abonnements.plan_commission_tiibntick_10'),
      translate('abonnements.vous_conservez_90_du_montant'),
      translate('abonnements.plan_tableau_de_bord_point_relais'),
      translate('abonnements.suivi_des_quotas_en_temps'),
      translate('abonnements.plan_support_prioritaire'),
    ],
  },
  {
    name: "PREMIUM",
    tagline: translate('abonnements.croissance_maximale'),
    price: 25000,
    highlight: false,
    quota: translate('abonnements.depots_illimites'),
    commissionPercent: 5,
    netPercent: 95,
    icon: <Star className="w-5 h-5" />,
    features: [
      translate('abonnements.depots_illimites'),
      translate('abonnements.plan_commission_tiibntick_5'),
      translate('abonnements.vous_conservez_95_du_montant'),
      translate('abonnements.plan_tableau_de_bord_complet'),
      translate('abonnements.analytics_avancees'),
      translate('abonnements.referencement_premium_sur_la_plateforme'),
      translate('abonnements.support_dedie_24_7'),
    ],
  },
]));

function PlanCardComponent({ plan, signup }: { plan: PlanCard; signup: boolean }) {
  const tr = useT()
  return (
    <motion.article
      whileHover={{ y: plan.highlight ? -8 : -6 }}
      transition={{ type: 'spring', stiffness: 300, damping: 22 }}
      className={cn(
        'relative flex h-full flex-col overflow-hidden rounded-2xl border p-7 xl:p-9',
        plan.highlight ? 'border-ink bg-ink text-paper shadow-[0_30px_80px_-30px_color-mix(in_oklab,var(--accent)_60%,transparent)]' : 'border-line bg-panel hover:border-accent/50',
      )}
    >
      {plan.highlight && <span aria-hidden className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full blur-3xl" style={{ background: 'color-mix(in oklab, var(--accent) 45%, transparent)' }} />}
      <div className="relative flex items-center justify-between gap-3">
        <span className={cn('inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 text-[11.5px] font-semibold uppercase tracking-[0.14em]', plan.highlight ? 'border-paper/25 text-paper' : 'border-line text-mute')}>{plan.icon}{plan.name}</span>
        {plan.badge && <span className="rounded-full bg-accent px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-accent-ink">{plan.badge}</span>}
      </div>
      <p className={cn('relative mt-4 text-[14px]', plan.highlight ? 'text-paper/70' : 'text-mute')}>{plan.tagline}</p>
      <p className="relative mt-6 flex items-end gap-1.5">
        <span className="font-serif text-[52px] leading-none tracking-[-0.02em] tnum">{plan.price === 0 ? tr('abonnements.gratuit') : plan.price.toLocaleString(appLocale())}</span>
        {plan.price > 0 && <span className={cn('mb-1.5 text-[13px]', plan.highlight ? 'text-paper/70' : 'text-mute')}>{tr('abonnements.fcfa_mois')}</span>}
      </p>
      <div className="relative mt-5 flex flex-wrap gap-2 text-[12px] font-medium">
        <span className={cn('rounded-full border px-2.5 py-1', plan.highlight ? 'border-paper/25' : 'border-line bg-sunken')}>{plan.quota}</span>
        <span className={cn('rounded-full border px-2.5 py-1 tnum', plan.highlight ? 'border-paper/25' : 'border-ok/30 bg-ok/10 text-ok')}>{tr('abonnements.net_share', { percent: plan.netPercent })}</span>
      </div>
      <ul className="relative mt-6 flex-1 space-y-3">
        {plan.features.map((f) => (
          <li key={f} className="flex items-start gap-2.5 text-[14px] leading-snug">
            <span className={cn('mt-0.5 grid size-5 shrink-0 place-items-center rounded-full', plan.highlight ? 'bg-accent text-accent-ink' : 'bg-accent-soft text-accent-strong')}><Check className="size-3" strokeWidth={3} aria-hidden /></span>
            <span className={plan.highlight ? 'text-paper/90' : 'text-ink/90'}>{f}</span>
          </li>
        ))}
      </ul>
      {signup && (
        <Link href="/register?role=freelancer" className={cn('relative mt-8 inline-flex h-12 items-center justify-center rounded-xl text-[14.5px] font-semibold transition-colors', plan.highlight ? 'bg-accent text-accent-ink hover:bg-accent/90' : 'border border-line bg-paper text-ink hover:border-accent hover:text-accent-strong')}>
          {plan.price === 0 ? tr('abonnements.cta_free') : tr('abonnements.cta_choose', { plan: plan.name })}
        </Link>
      )}
    </motion.article>
  )
}

export default function AbonnementsPage() {
  const tr = useT()
  const [activeTab, setActiveTab] = useState<'freelancer' | 'relaypoint'>('freelancer')
  const currentPlans = activeTab === 'freelancer' ? freelancerPlans : relayPointPlans
  const tabs = [['freelancer', tr('abonnements.livreurs_freelancer')], ['relaypoint', tr('abonnements.points_relais')]] as const

  return (
    <div className="min-h-screen bg-paper">
      <ScrollProgress />
      <header className="sticky top-0 z-40 border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-[1760px] items-center gap-3 px-5 sm:px-8 xl:px-14">
          <Link href="/" aria-label={tr('shell.home')}><Brand /></Link>
          <div className="ml-auto flex items-center gap-1.5">
            <LanguageSwitcher />
            <ThemeToggle />
            <Link href="/" className="group ml-1 inline-flex items-center gap-1.5 text-[13.5px] font-medium text-accent-strong hover:underline">
              <ArrowLeft size={15} aria-hidden className="transition-transform duration-300 group-hover:-translate-x-1" />
              <span className="hidden sm:inline">{tr('abonnements.retour_a_l_accueil')}</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="relative isolate mx-auto w-full max-w-[1760px] overflow-hidden px-5 py-16 sm:px-8 sm:py-24 xl:px-14">
        <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 -z-10 size-[620px] -translate-x-1/2 rounded-full blur-[130px]" style={{ background: 'color-mix(in oklab, var(--accent) 18%, transparent)' }} />
        <Reveal className="mx-auto mb-12 max-w-3xl text-center">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-panel px-3 py-1 text-[11.5px] font-medium uppercase tracking-[0.14em] text-mute"><Zap className="size-3.5 text-accent" aria-hidden />{tr('abonnements.tarifs_abonnements')}</p>
          <h1 className="font-serif text-[44px] leading-[1.03] tracking-[-0.01em] text-ink sm:text-[68px]">{tr('abonnements.choisissez_votre_formule')}</h1>
          <p className="mt-5 text-[17px] text-mute">{tr('abonnements.des_plans_concus_pour_chaque')}</p>
        </Reveal>

        <div role="tablist" className="mx-auto mb-12 flex w-fit gap-1 rounded-xl border border-line bg-panel p-1">
          {tabs.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={activeTab === id} type="button" onClick={() => setActiveTab(id)} className={cn('relative rounded-lg px-5 py-2.5 text-[14px] font-medium transition-colors', activeTab === id ? 'text-accent-ink' : 'text-mute hover:text-ink')}>
              {activeTab === id && <motion.span layoutId="plan-tab" className="absolute inset-0 rounded-lg bg-accent-strong" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
              <span className="relative">{label}</span>
            </button>
          ))}
        </div>

        <div className="mb-10 text-center">
          <h2 className="font-serif text-[28px] text-ink">{activeTab === 'freelancer' ? tr('abonnements.plans_freelancer_livreur') : tr('abonnements.plans_point_relais')}</h2>
          <p className="mt-2 text-mute">{activeTab === 'freelancer' ? tr('abonnements.gerez_vos_livraisons_avec_un') : tr('abonnements.acceptez_des_depots_de_colis')}</p>
        </div>

        <Stagger key={activeTab} className="mx-auto grid max-w-[1400px] items-stretch gap-6 md:grid-cols-3 xl:gap-8">
          {currentPlans.map((plan) => (
            <StaggerItem key={plan.name} className="h-full"><PlanCardComponent plan={plan} signup={activeTab === 'freelancer'} /></StaggerItem>
          ))}
        </Stagger>
        {activeTab === 'relaypoint' && <p className="mt-6 text-center text-[13px] text-mute">{tr('abonnements.relay_soon')}</p>}

        <Reveal className="mx-auto mt-14 flex max-w-[1400px] flex-col items-start gap-4 rounded-2xl border border-accent/25 bg-accent-soft/50 p-6 sm:flex-row sm:items-center md:p-8">
          <ShieldCheck className="size-9 shrink-0 text-accent-strong" aria-hidden />
          <div>
            <p className="font-semibold text-ink">{tr('abonnements.transparence_totale_sur_les_commissions')}</p>
            <p className="mt-1 text-[14px] text-mute">{tr('abonnements.la_commission_tiibntick_est_deduite')}</p>
          </div>
        </Reveal>

        <Reveal className="mt-8 text-center">
          <p className="mb-3 text-[13px] font-medium text-mute">{tr('abonnements.paiement_accepte_via')}</p>
          <ul className="flex flex-wrap justify-center gap-3">
            {['Mobile Money', 'Orange Money', tr('abonnements.especes')].map((m) => <li key={m} className="rounded-lg border border-line bg-panel px-4 py-2 text-[12.5px] font-medium text-mute">{m}</li>)}
          </ul>
        </Reveal>
      </main>
    </div>
  )
}
