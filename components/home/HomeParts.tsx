'use client'

import { motion } from 'framer-motion'
import { ArrowRight, BadgeCheck, MessagesSquare } from 'lucide-react'
import type { ReactNode } from 'react'

import { EASE, Spotlight } from '@/components/motion/primitives'
import { Tag } from '@/components/ui/status'
import { translate, lazyValue } from '@/lib/i18n/global'
import { cn } from '@/lib/utils'

/** Les deux processus de mise en relation TiiBnTick (asymétrie d'information sur le prix). */
export const MODES = lazyValue(() => ({
  go: { name: 'Go', badge: translate('home.homeparts.prix_fixe'), Icon: BadgeCheck },
  freelancer: { name: 'Freelancer', badge: translate('expedition.user.devis'), Icon: MessagesSquare },
}))

/** Titre de section de l'accueil, en serif, avec filet. */
export function HomeSection({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3.5">
      <h2 className="flex items-center gap-3 text-[11.5px] font-medium uppercase tracking-[0.14em] text-faint">
        {title}
        <span aria-hidden className="h-px flex-1 bg-hair" />
      </h2>
      {children}
    </section>
  )
}

/** Carte d'action d'un mode (Go ou Freelancer), identique côté client et côté livreur. */
export function ModeCard(props: {
  mode: keyof typeof MODES
  title: string
  description: string
  cta: string
  count?: number
  loading?: boolean
  onClick: () => void
}) {
  const m = MODES[props.mode]
  const go = props.mode === 'go'
  return (
    <Spotlight className="h-full">
      <button
        type="button"
        onClick={props.onClick}
        className="group/card flex h-full w-full flex-col gap-4 p-5 text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
      >
        <div className="flex items-center gap-3">
          <span className={cn('grid size-10 place-items-center rounded-xl border', go ? 'border-info/25 bg-info/10 text-info' : 'border-accent/25 bg-accent-soft text-accent-strong')}>
            <m.Icon size={20} aria-hidden />
          </span>
          <div className="flex items-center gap-2">
            <Tag tone={go ? 'info' : 'neutral'} className={cn(!go && 'border-accent/30 bg-accent-soft text-accent-strong')}>{m.name}</Tag>
            <span className="text-[12px] text-faint">{m.badge}</span>
          </div>
          {props.count !== undefined && (
            <span className="ml-auto font-serif text-[34px] leading-none text-ink tnum">{props.loading ? <span className="skeleton inline-block h-7 w-8 align-middle" aria-hidden /> : props.count}</span>
          )}
        </div>
        <div className="flex-1">
          <p className="font-serif text-[22px] leading-tight text-ink">{props.title}</p>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-mute">{props.description}</p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-accent-strong transition-all duration-300 group-hover/card:gap-2.5">
          {props.cta} <ArrowRight size={15} aria-hidden />
        </span>
      </button>
    </Spotlight>
  )
}

/** Ligne « à faire maintenant ». */
export function TodoRow(props: { label: string; count?: number; loading?: boolean; onClick: () => void; index?: number }) {
  const active = (props.count ?? 0) > 0
  return (
    <motion.button
      type="button"
      onClick={props.onClick}
      initial={{ opacity: 0, x: -12 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.4, delay: (props.index ?? 0) * 0.07, ease: EASE }}
      whileHover={{ x: 4 }}
      className="flex w-full items-center justify-between rounded-xl border border-line bg-panel px-4 py-3.5 text-left transition-colors hover:border-accent/40 focus-visible:outline-2 focus-visible:outline-accent"
    >
      <span className="text-[14px] text-ink">{props.label}</span>
      <span className="flex items-center gap-3">
        {props.count !== undefined && (
          <span className={cn('min-w-6 rounded-full px-2 py-0.5 text-center text-[13px] font-semibold tnum', active ? 'bg-accent-soft text-accent-strong' : 'bg-sunken text-faint')}>
            {props.loading ? '…' : props.count}
          </span>
        )}
        <ArrowRight size={16} className="text-faint" aria-hidden />
      </span>
    </motion.button>
  )
}

/** Bandeau pour proposer l'autre profil, ou y basculer. */
export function OtherProfileBanner(props: { text: string; cta: string; onClick: () => void }) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-sunken/60 p-4 sm:flex-row sm:items-center">
      <p className="flex-1 text-[13.5px] text-mute">{props.text}</p>
      <button type="button" onClick={props.onClick} className="inline-flex items-center gap-1.5 whitespace-nowrap text-[13.5px] font-medium text-accent-strong hover:underline">
        {props.cta} <ArrowRight size={14} aria-hidden />
      </button>
    </div>
  )
}
