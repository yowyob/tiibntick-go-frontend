'use client'

import { motion } from 'framer-motion'
import { ArrowRight, BadgeCheck, Check, ChevronsDown, Copy, MapPin, PackageCheck, Radio } from 'lucide-react'
import Link from 'next/link'

import { Depth, DepthScene, EASE, Float, Parallax } from '@/components/motion/primitives'
import { buttonVariants } from '@/components/ui/button'
import { useT } from '@/context/I18nContext'
import { cn } from '@/lib/utils'
import { WRAP } from './parts'

const ROUTE = 'M56 300 C 150 120, 250 330, 360 210 S 520 60, 600 130'

/** Fond du héros : quadrillage en fondu, halos qui dérivent lentement, décalés au défilement. */
function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-0 opacity-70 [mask-image:radial-gradient(ellipse_80%_70%_at_50%_30%,#000_35%,transparent_100%)]"
        style={{ backgroundImage: 'linear-gradient(var(--hair) 1px, transparent 1px), linear-gradient(90deg, var(--hair) 1px, transparent 1px)', backgroundSize: '56px 56px' }}
      />
      <Parallax distance={160} className="absolute -left-40 -top-40 size-[640px]">
        <motion.div
          className="size-full rounded-full blur-[110px]"
          style={{ background: 'color-mix(in oklab, var(--accent) 30%, transparent)' }}
          animate={{ x: [0, 70, 0], y: [0, 50, 0], scale: [1, 1.15, 1] }}
          transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }}
        />
      </Parallax>
      <Parallax distance={90} className="absolute -right-32 top-24 size-[560px]">
        <motion.div
          className="size-full rounded-full blur-[120px]"
          style={{ background: 'color-mix(in oklab, var(--info) 22%, transparent)' }}
          animate={{ x: [0, -60, 0], y: [0, 70, 0], scale: [1, 1.1, 1] }}
          transition={{ duration: 19, repeat: Infinity, ease: 'easeInOut' }}
        />
      </Parallax>
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-paper to-transparent" />
    </div>
  )
}

function Pin({ x, y, label, delay }: { x: number; y: number; label: string; delay: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <motion.circle r="9" fill="none" stroke="var(--accent)" strokeWidth="1.5" initial={{ opacity: 0.7, scale: 1 }} animate={{ opacity: [0.7, 0], scale: [1, 3] }} transition={{ duration: 2.4, delay, repeat: Infinity, ease: 'easeOut' }} />
      <circle r="7" fill="var(--panel)" stroke="var(--accent)" strokeWidth="2.5" />
      <circle r="2.6" fill="var(--accent)" />
      <text y="-17" textAnchor="middle" className="fill-[var(--mute)] text-[11px] font-medium">{label}</text>
    </g>
  )
}

/** Carte illustrative : trajet qui se dessine, colis qui le parcourt, pastilles à plusieurs profondeurs. */
function RouteScene() {
  const tr = useT()
  const steps = [tr('landing.scene.picked'), tr('landing.scene.enroute'), tr('landing.scene.delivered')]
  return (
    <DepthScene className="mx-auto w-full max-w-[680px] lg:max-w-none">
      <div role="img" aria-label={tr('landing.scene.label')} className="relative aspect-[4/3.1] w-full">
        <div className="absolute inset-0 overflow-hidden rounded-3xl border border-line bg-panel/80 shadow-[0_40px_120px_-40px_color-mix(in_oklab,var(--accent)_45%,transparent)] backdrop-blur">
          <svg viewBox="0 0 660 400" className="absolute inset-0 size-full" aria-hidden>
            <defs>
              <pattern id="roads" width="44" height="44" patternUnits="userSpaceOnUse">
                <path d="M0 22H44M22 0V44" stroke="var(--hair)" strokeWidth="1" />
              </pattern>
              <linearGradient id="trail" x1="0" x2="1">
                <stop offset="0" stopColor="var(--accent)" stopOpacity="0.15" />
                <stop offset="1" stopColor="var(--accent)" />
              </linearGradient>
            </defs>
            <rect width="660" height="400" fill="url(#roads)" />
            <path d="M0 340 C 120 300, 200 360, 330 330 S 560 300, 660 350 L660 400 L0 400Z" fill="var(--sunken)" opacity="0.7" />
            <path d={ROUTE} fill="none" stroke="var(--line)" strokeWidth="7" strokeLinecap="round" />
            <motion.path d={ROUTE} fill="none" stroke="url(#trail)" strokeWidth="4" strokeLinecap="round" strokeDasharray="1 9" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 2.2, delay: 0.5, ease: 'easeInOut' }} />
            <Pin x={56} y={300} label="Bastos" delay={0} />
            <Pin x={600} y={130} label="Mvan" delay={1.1} />
          </svg>
          <motion.div
            aria-hidden
            className="absolute left-0 top-0 grid size-9 place-items-center rounded-full bg-ink text-paper shadow-lg"
            style={{ offsetPath: `path("${ROUTE}")`, offsetRotate: '0deg', scale: 1 }}
            initial={{ offsetDistance: '0%' }}
            animate={{ offsetDistance: ['0%', '100%'] }}
            transition={{ duration: 9, delay: 1, repeat: Infinity, repeatDelay: 1.2, ease: 'easeInOut' }}
          >
            <PackageCheck size={17} />
          </motion.div>
        </div>

        <Depth z={70} className="absolute -left-3 top-5 sm:-left-8">
          <Float amplitude={9} duration={6.5}>
            <div className="w-[236px] rounded-xl border border-line bg-panel/95 p-3.5 shadow-xl backdrop-blur">
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium uppercase tracking-[0.12em] text-faint">
                {tr('landing.scene.code')}
                <span className="rounded border border-line px-1.5 py-0.5 normal-case tracking-normal text-mute">{tr('landing.scene.example')}</span>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-lg border border-accent/30 bg-accent-soft/70 px-3 py-2">
                <span className="font-mono text-[15px] font-semibold tracking-wide text-accent-strong tnum">TNT-4821</span>
                <span className="inline-flex items-center gap-1 text-[12px] text-accent-strong"><Copy size={13} aria-hidden />{tr('landing.scene.copy')}</span>
              </div>
            </div>
          </Float>
        </Depth>

        <Depth z={110} className="absolute -right-2 bottom-6 sm:-right-8">
          <Float amplitude={12} duration={7.5} delay={0.8}>
            <div className="w-[260px] rounded-xl border border-line bg-panel/95 p-4 shadow-2xl backdrop-blur">
              <p className="mb-3 flex items-center gap-2 text-[12px] font-medium text-ink"><Radio size={14} className="text-ok" aria-hidden />{tr('landing.scene.live')}</p>
              <ol className="space-y-2.5">
                {steps.map((s, i) => (
                  <motion.li key={s} className="flex items-center gap-2.5 text-[12.5px] text-mute" initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 1 + i * 0.35, duration: 0.5, ease: EASE }}>
                    <span className={cn('grid size-5 place-items-center rounded-full border', i < 2 ? 'border-ok/40 bg-ok/10 text-ok' : 'border-line text-faint')}>
                      {i < 2 ? <Check size={11} aria-hidden /> : <MapPin size={11} aria-hidden />}
                    </span>
                    {s}
                  </motion.li>
                ))}
              </ol>
            </div>
          </Float>
        </Depth>

        <Depth z={150} className="absolute right-[12%] top-[-18px]">
          <Float amplitude={7} duration={5.2} delay={0.4}>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-info/30 bg-panel px-3 py-1.5 text-[12px] font-medium text-info shadow-lg"><BadgeCheck size={14} aria-hidden />{tr('landing.scene.go_chip')}</span>
          </Float>
        </Depth>
        <Depth z={130} className="absolute bottom-[-14px] left-[14%]">
          <Float amplitude={8} duration={6} delay={1.4}>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-panel px-3 py-1.5 text-[12px] font-semibold text-accent-strong shadow-lg tnum">{tr('landing.scene.quote_chip')}</span>
          </Float>
        </Depth>
      </div>
    </DepthScene>
  )
}

export function Hero() {
  const tr = useT()
  return (
    <section className="relative isolate overflow-hidden">
      <Backdrop />
      <div className={cn(WRAP, 'relative grid min-h-[calc(100svh-3.5rem)] items-center gap-12 py-14 lg:grid-cols-[1.02fr_1fr] lg:gap-10 xl:gap-20 sm:py-20')}>
        <div>
          <p className="rise inline-flex items-center gap-2 rounded-full border border-line bg-panel/70 px-3 py-1 text-[12px] font-medium uppercase tracking-[0.14em] text-mute backdrop-blur">
            <span className="size-1.5 rounded-full bg-accent" />{tr('landing.hero.eyebrow')}
          </p>
          <h1 className="rise mt-5 font-serif text-[46px] leading-[1.02] tracking-[-0.015em] text-ink sm:text-[72px] xl:text-[92px]">
            {tr('landing.hero.title_a')}{' '}
            <em className="relative whitespace-nowrap bg-gradient-to-r from-accent-strong to-accent bg-clip-text pr-1 text-transparent [text-wrap:balance]">{tr('landing.hero.title_b')}</em>
          </h1>
          <p className="rise mt-6 max-w-xl text-[17px] leading-relaxed text-mute xl:text-[19px]">{tr('landing.hero.text')}</p>
          <div className="rise mt-9 flex flex-wrap gap-3">
            <Link href="/send-parcel" className={cn(buttonVariants({ size: 'lg' }), 'group h-12 px-6 text-[15px]')}>
              {tr('app.envoyer_un_colis')}
              <ArrowRight className="transition-transform duration-300 group-hover:translate-x-1" />
            </Link>
            <Link href="/register?role=freelancer" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'h-12 bg-panel/60 px-6 text-[15px] backdrop-blur')}>{tr('landing.hero.deliver')}</Link>
          </div>
          <p className="rise mt-4 text-[13px] text-mute">{tr('landing.hero.note')}</p>
        </div>
        <RouteScene />
      </div>
      <a href="#modes" className="absolute bottom-5 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-1 text-[11.5px] uppercase tracking-[0.16em] text-faint transition-colors hover:text-ink lg:flex">
        {tr('landing.hero.scroll')}
        <motion.span animate={{ y: [0, 6, 0] }} transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}><ChevronsDown size={16} aria-hidden /></motion.span>
      </a>
    </section>
  )
}
