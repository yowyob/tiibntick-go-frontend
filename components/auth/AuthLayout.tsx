'use client'

import { motion } from 'framer-motion'
import { KeyRound, LifeBuoy, Radar } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'

import LanguageSwitcher from '@/components/LanguageSwitcher'
import { EASE, Float, Parallax, Stagger, StaggerItem } from '@/components/motion/primitives'
import { ThemeToggle } from '@/components/theme-toggle'
import { Brand, BrandMark } from '@/components/ui/brand'
import { useT } from '@/context/I18nContext'

const ROUTE = 'M-20 520 C 120 300, 240 560, 380 380 S 560 140, 700 220'

/** Panneau de gauche (grands écrans) : promesse du produit, trajet qui se dessine, atouts qui apparaissent un à un. */
function Aside() {
  const tr = useT()
  const points = [
    [KeyRound, 'codes'],
    [Radar, 'live'],
    [LifeBuoy, 'mediation'],
  ] as const
  return (
    <aside className="relative hidden overflow-hidden bg-ink text-paper lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
      <Parallax distance={-60} className="absolute inset-0">
        <motion.div className="absolute -left-24 -top-24 size-[480px] rounded-full blur-[110px]" style={{ background: 'color-mix(in oklab, var(--accent) 45%, transparent)' }} animate={{ x: [0, 50, 0], y: [0, 40, 0] }} transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }} />
        <motion.div className="absolute -bottom-24 -right-16 size-[420px] rounded-full blur-[110px]" style={{ background: 'color-mix(in oklab, var(--info) 30%, transparent)' }} animate={{ x: [0, -40, 0], y: [0, -50, 0] }} transition={{ duration: 17, repeat: Infinity, ease: 'easeInOut' }} />
      </Parallax>
      <svg aria-hidden viewBox="0 0 680 640" className="pointer-events-none absolute inset-0 size-full opacity-60" preserveAspectRatio="xMidYMid slice">
        <motion.path d={ROUTE} fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 11" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 2.4, delay: 0.3, ease: 'easeInOut' }} />
      </svg>

      <Link href="/" aria-label={tr('shell.home')} className="relative flex items-center gap-2.5">
        <BrandMark size={32} />
        <span className="text-[17px] font-semibold tracking-[-0.01em]">TiiBn<span className="text-accent">Tick</span> <span className="text-[11px] font-medium uppercase tracking-[0.16em] text-paper/50">Go</span></span>
      </Link>

      <div className="relative max-w-xl">
        <motion.h2 className="font-serif text-[48px] leading-[1.04] xl:text-[64px]" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: EASE }}>
          {tr('landing.hero.title_a')} <em className="text-accent">{tr('landing.hero.title_b')}</em>
        </motion.h2>
        <motion.p className="mt-5 text-[16px] leading-relaxed text-paper/70" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.15, ease: EASE }}>{tr('landing.hero.text')}</motion.p>
        <Stagger tag="ul" gap={0.14} className="mt-10 space-y-3">
          {points.map(([Icon, id]) => (
            <StaggerItem tag="li" key={id}>
              <Float amplitude={4} duration={5 + points.findIndex((p) => p[1] === id)}>
                <div className="flex items-center gap-4 rounded-xl border border-paper/15 bg-paper/[0.06] px-4 py-3 backdrop-blur transition-colors hover:border-accent/50 hover:bg-paper/[0.1]">
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-paper/10 text-accent"><Icon size={19} aria-hidden /></span>
                  <div>
                    <p className="text-[14.5px] font-medium">{tr(`landing.trust.${id}_title`)}</p>
                    <p className="text-[13px] text-paper/60">{tr(`landing.trust.${id}_text`)}</p>
                  </div>
                </div>
              </Float>
            </StaggerItem>
          ))}
        </Stagger>
      </div>

      <p className="relative text-[12px] text-paper/40">© {new Date().getFullYear()} TiiBnTick — Yowyob</p>
    </aside>
  )
}

/** Mise en page des écrans d'accès (connexion, inscription, mot de passe) : panneau animé + formulaire centré. */
export function AuthLayout({ children }: { children: ReactNode }) {
  const tr = useT()
  return (
    <div className="grid min-h-screen bg-paper lg:grid-cols-[1.05fr_1fr]">
      <Aside />
      <div className="relative flex min-h-screen flex-col">
        <div className="flex items-center justify-between px-5 py-4 sm:px-8">
          <Link href="/" aria-label={tr('shell.home')} className="lg:invisible"><Brand /></Link>
          <div className="flex items-center gap-1.5"><LanguageSwitcher /><ThemeToggle /></div>
        </div>
        <main className="flex flex-1 items-center justify-center px-5 pb-16 sm:px-8">
          <motion.div className="w-full max-w-lg" initial={{ y: 18 }} animate={{ y: 0 }} transition={{ duration: 0.55, ease: EASE }}>{children}</motion.div>
        </main>
      </div>
    </div>
  )
}
