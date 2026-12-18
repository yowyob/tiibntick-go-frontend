'use client'

import { motion } from 'framer-motion'
import { ArrowRight, Bike, FileText, Gauge, KeyRound, LifeBuoy, MessagesSquare, Radar, Sparkles } from 'lucide-react'
import Link from 'next/link'

import { EASE, Float, Parallax, Reveal, Spotlight, Stagger, StaggerItem } from '@/components/motion/primitives'
import { buttonVariants } from '@/components/ui/button'
import { useT } from '@/context/I18nContext'
import { cn } from '@/lib/utils'
import { CodeVisual } from './CodeVisual'
import { Block, WRAP } from './parts'

const TRUST = [
  { icon: KeyRound, id: 'codes', span: 'lg:col-span-2 lg:row-span-2' },
  { icon: Radar, id: 'live', span: 'lg:col-span-2' },
  { icon: LifeBuoy, id: 'mediation', span: '' },
  { icon: FileText, id: 'waybill', span: '' },
] as const

/** Bandeau défilant des atouts, juste sous le héros. */
export function Marquee() {
  const tr = useT()
  const words = [tr('landing.trust.codes_title'), tr('landing.trust.live_title'), tr('send.mode.go.title'), tr('landing.trust.mediation_title'), tr('send.mode.freelancer.title'), tr('landing.trust.waybill_title')]
  const row = [...words, ...words]
  return (
    <div aria-hidden className="group/marquee relative overflow-hidden border-y border-line bg-panel/60 py-4 backdrop-blur [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)]">
      <div className="marquee-track flex w-max items-center gap-10 group-hover/marquee:[animation-play-state:paused]">
        {[0, 1].map((k) => (
          <div key={k} className="flex shrink-0 items-center gap-10">
            {row.map((w, i) => (
              <span key={`${k}-${i}`} className="flex items-center gap-10 font-serif text-[22px] text-mute">
                {w}<Sparkles size={14} className="text-accent" />
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

/** Les deux modes, côte à côte sur toute la largeur, reliés par un « ou ». */
export function Modes() {
  const tr = useT()
  const modes = [
    { id: 'go', icon: Gauge, href: '/send-parcel?mode=go', tint: 'from-info/15' },
    { id: 'freelancer', icon: MessagesSquare, href: '/send-parcel?mode=freelancer', tint: 'from-accent/20' },
  ] as const
  return (
    <Block id="modes" tinted badge={tr('landing.modes.eyebrow')} title={tr('landing.modes.title')} intro={tr('landing.modes.desc')}>
      <div className="relative grid gap-6 lg:grid-cols-2 lg:gap-10">
        <span aria-hidden className="absolute left-1/2 top-1/2 z-10 hidden size-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-line bg-paper font-serif text-[15px] italic text-mute shadow-lg lg:grid">{tr('landing.modes.or')}</span>
        {modes.map(({ id, icon: Icon, href, tint }, i) => (
          <Reveal key={id} x={i === 0 ? -40 : 40} y={0}>
            <Spotlight lift={7} className="h-full">
              <Link href={href} className="relative flex h-full flex-col gap-6 p-7 sm:p-9 xl:p-12">
                <span aria-hidden className={cn('pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-gradient-to-br to-transparent blur-3xl transition-transform duration-700 group-hover/spot:scale-125', tint)} />
                <div className="relative flex items-start justify-between">
                  <Float amplitude={6} duration={5 + i}>
                    <span className="flex size-14 items-center justify-center rounded-2xl border border-line bg-sunken text-mute transition-colors duration-300 group-hover/spot:border-accent/40 group-hover/spot:bg-accent-soft group-hover/spot:text-accent-strong"><Icon size={26} aria-hidden /></span>
                  </Float>
                  <span className="font-mono text-[12px] text-faint">0{i + 1}</span>
                </div>
                <div className="relative">
                  <h3 className="font-serif text-[34px] leading-tight text-ink xl:text-[44px]">{tr(`send.mode.${id}.title`)}</h3>
                  <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-mute xl:text-[16.5px]">{tr(`send.mode.${id}.text`)}</p>
                </div>
                <ul className="relative space-y-2 text-[14px] text-mute">
                  {[1, 2, 3].map((n) => (
                    <li key={n} className="flex items-center gap-2.5"><span className="size-1.5 rounded-full bg-accent" />{tr(`send.mode.${id}.point${n}`)}</li>
                  ))}
                </ul>
                <span className="relative mt-auto inline-flex items-center gap-2 pt-2 text-[14.5px] font-semibold text-accent-strong">
                  {tr(`landing.modes.${id}_cta`)}
                  <ArrowRight size={17} aria-hidden className="transition-transform duration-300 group-hover/spot:translate-x-1.5" />
                </span>
              </Link>
            </Spotlight>
          </Reveal>
        ))}
      </div>
    </Block>
  )
}

/** Quatre étapes sur une même ligne ; le fil se dessine quand la section entre à l'écran. */
export function How() {
  const tr = useT()
  return (
    <Block id="how" badge={tr('landing.how.eyebrow')} title={tr('landing.how.title')} intro={tr('landing.how.desc')}>
      <div className="relative">
        <motion.span
          aria-hidden
          className="absolute left-0 right-0 top-[26px] hidden h-px origin-left bg-gradient-to-r from-accent via-line to-transparent lg:block"
          initial={{ scaleX: 0 }}
          whileInView={{ scaleX: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 1.4, ease: EASE }}
        />
        <Stagger tag="ol" gap={0.14} className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4 xl:gap-12">
          {[1, 2, 3, 4].map((n) => (
            <StaggerItem tag="li" key={n} className="group/step relative">
              <span className="relative grid size-[52px] place-items-center rounded-full border border-line bg-panel font-mono text-[14px] text-mute tnum transition-all duration-300 group-hover/step:scale-110 group-hover/step:border-accent group-hover/step:bg-accent group-hover/step:text-accent-ink">0{n}</span>
              <h3 className="mt-5 text-[19px] font-semibold text-ink">{tr(`landing.how.s${n}_title`)}</h3>
              <p className="mt-2 text-[14.5px] leading-relaxed text-mute">{tr(`landing.how.s${n}_text`)}</p>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </Block>
  )
}

/** Atouts en mosaïque : la première tuile occupe deux fois plus de place. */
export function Trust() {
  const tr = useT()
  return (
    <Block id="trust" tinted badge={tr('landing.trust.eyebrow')} title={tr('landing.trust.title')} intro={tr('landing.trust.desc')}>
      <Stagger className="grid auto-rows-fr gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:gap-6">
        {TRUST.map(({ icon: Icon, id, span }, i) => (
          <StaggerItem key={id} className={span}>
            <Spotlight className="h-full">
              <div className={cn('flex h-full flex-col p-6 xl:p-8', i === 0 && 'lg:justify-between')}>
                {i === 0 ? <CodeVisual /> : (
                  <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-sunken text-mute transition-colors duration-300 group-hover/spot:border-accent/40 group-hover/spot:bg-accent-soft group-hover/spot:text-accent-strong"><Icon size={20} aria-hidden /></span>
                )}
                <div className="mt-6">
                  <h3 className={cn('font-semibold text-ink', i === 0 ? 'font-serif text-[30px] font-normal xl:text-[38px]' : 'text-[17px]')}>{tr(`landing.trust.${id}_title`)}</h3>
                  <p className={cn('mt-2 leading-relaxed text-mute', i === 0 ? 'max-w-md text-[15.5px]' : 'text-[14px]')}>{tr(`landing.trust.${id}_text`)}</p>
                </div>
              </div>
            </Spotlight>
          </StaggerItem>
        ))}
      </Stagger>
    </Block>
  )
}

/** Bandeau pleine largeur à l'attention des livreurs. */
export function DriverBand() {
  const tr = useT()
  return (
    <section className="relative isolate overflow-hidden bg-ink py-20 text-paper sm:py-28">
      <Parallax distance={-80} className="absolute inset-0 -z-10">
        <div className="absolute -left-20 top-0 size-[520px] rounded-full blur-[120px]" style={{ background: 'color-mix(in oklab, var(--accent) 45%, transparent)' }} />
        <div className="absolute -right-20 bottom-0 size-[420px] rounded-full blur-[120px]" style={{ background: 'color-mix(in oklab, var(--info) 30%, transparent)' }} />
      </Parallax>
      <div aria-hidden className="absolute inset-0 -z-10 opacity-[0.12] [mask-image:radial-gradient(ellipse_70%_80%_at_50%_50%,#000,transparent)]" style={{ backgroundImage: 'linear-gradient(currentColor 1px, transparent 1px), linear-gradient(90deg, currentColor 1px, transparent 1px)', backgroundSize: '48px 48px' }} />
      <div className={cn(WRAP, 'grid items-center gap-10 lg:grid-cols-[auto_1fr_auto] lg:gap-16')}>
        <Reveal scale={0.85} y={0}>
          <Float amplitude={12} duration={6}>
            <span className="grid size-24 place-items-center rounded-3xl border border-paper/20 bg-paper/10 backdrop-blur xl:size-32"><Bike className="size-10 xl:size-14" aria-hidden /></span>
          </Float>
        </Reveal>
        <Reveal delay={0.1}>
          <p className="inline-flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-[0.16em] text-paper/60"><span className="h-px w-8 bg-accent" />{tr('landing.driver.eyebrow')}</p>
          <h2 className="mt-3 max-w-3xl font-serif text-[36px] leading-[1.05] sm:text-[52px] xl:text-[64px]">{tr('landing.driver.title')}</h2>
          <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-paper/70">{tr('landing.driver.text')}</p>
        </Reveal>
        <Reveal delay={0.2} x={30} y={0}>
          <Link href="/register?role=freelancer" className={cn(buttonVariants({ size: 'lg' }), 'group h-14 bg-accent px-8 text-[16px] text-accent-ink hover:bg-accent/90')}>
            {tr('app.devenir_livreur')}
            <ArrowRight className="transition-transform duration-300 group-hover:translate-x-1.5" />
          </Link>
        </Reveal>
      </div>
    </section>
  )
}
