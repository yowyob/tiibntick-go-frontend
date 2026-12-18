'use client'

import { motion, useMotionValueEvent, useScroll } from 'framer-motion'
import { ArrowUp, Mail, MapPin, PackageCheck } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'

import LanguageSwitcher from '@/components/LanguageSwitcher'
import { Hero } from '@/components/landing/Hero'
import { Asymmetry, Disputes } from '@/components/landing/Explain'
import { WRAP } from '@/components/landing/parts'
import { DriverBand, How, Marquee, Modes, Trust } from '@/components/landing/Sections'
import { ScrollProgress } from '@/components/motion/primitives'
import { ThemeToggle } from '@/components/theme-toggle'
import { Brand } from '@/components/ui/brand'
import { buttonVariants } from '@/components/ui/button'
import { useAuth } from '@/context/AuthContext'
import { useT } from '@/context/I18nContext'
import { homePathFor } from '@/lib/auth-mapper'
import { cn } from '@/lib/utils'

const NAV = [
  ['modes', 'landing.nav.modes'],
  ['asymetrie', 'landing.explain.nav_modes'],
  ['how', 'landing.nav.how'],
  ['trust', 'landing.nav.trust'],
  ['confiance', 'landing.explain.nav_disputes'],
] as const

/** Repère la section visible pour mettre le lien du menu en évidence. */
function useActiveSection() {
  const [active, setActive] = useState<string>('')
  useEffect(() => {
    const seen = new Map<string, number>()
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(e.target.id, e.isIntersecting ? e.intersectionRatio : 0)
        const best = [...seen.entries()].sort((a, b) => b[1] - a[1])[0]
        setActive(best && best[1] > 0 ? best[0] : '')
      },
      { rootMargin: '-30% 0px -55% 0px', threshold: [0, 0.1, 0.4, 0.8] },
    )
    NAV.forEach(([id]) => { const el = document.getElementById(id); if (el) io.observe(el) })
    return () => io.disconnect()
  }, [])
  return active
}

export default function Landing() {
  const tr = useT()
  const { user } = useAuth()
  const active = useActiveSection()
  const { scrollY } = useScroll()
  const [scrolled, setScrolled] = useState(false)
  useMotionValueEvent(scrollY, 'change', (y) => setScrolled(y > 24))

  return (
    <div className="min-h-screen bg-paper">
      <ScrollProgress />
      <header className={cn('sticky top-0 z-40 border-b backdrop-blur transition-[background-color,border-color,box-shadow] duration-300', scrolled ? 'border-line bg-paper/90 shadow-[0_8px_30px_-18px_rgba(0,0,0,0.35)]' : 'border-transparent bg-paper/40')}>
        <div className={cn(WRAP, 'flex h-14 items-center gap-3')}>
          <Link href="/" aria-label={tr('shell.home')}><Brand /></Link>
          <nav aria-label={tr('landing.nav.label')} className="ml-4 hidden items-center gap-0.5 xl:flex">
            {NAV.map(([id, key]) => (
              <a key={id} href={`#${id}`} aria-current={active === id ? 'true' : undefined} className={cn('relative whitespace-nowrap rounded-md px-3 py-1.5 text-[13.5px] transition-colors hover:bg-sunken hover:text-ink', active === id ? 'text-ink' : 'text-mute')}>
                {tr(key)}
                {active === id && <motion.span layoutId="nav-active" className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-accent" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1.5">
            <LanguageSwitcher />
            <ThemeToggle />
            {user ? (
              <Link href={homePathFor(user.userType)} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'hidden sm:inline-flex')}>{tr('landing.nav.space')}</Link>
            ) : (
              <Link href="/login" className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'hidden sm:inline-flex')}>{tr('landing.nav.login')}</Link>
            )}
            <Link href="/send-parcel" className={cn(buttonVariants({ size: 'sm' }), 'hidden sm:inline-flex')}>{tr('app.envoyer_un_colis')}</Link>
          </div>
        </div>
      </header>

      <main>
        <Hero />
        <Marquee />
        <Modes />
        <Asymmetry />
        <How />
        <Trust />
        <Disputes />
        <DriverBand />
      </main>

      <footer className="border-t border-line py-12">
        <div className={cn(WRAP, 'grid gap-10 md:grid-cols-[1.4fr_1fr_auto]')}>
          <div className="max-w-sm space-y-3">
            <Brand />
            <p className="text-[13.5px] leading-relaxed text-mute">{tr('landing.footer.text')}</p>
            <ul className="space-y-1.5 text-[13px] text-mute">
              <li className="flex items-center gap-2"><MapPin size={14} aria-hidden />{tr('app.douala_cameroun')}</li>
              <li className="flex items-center gap-2"><Mail size={14} aria-hidden /><a className="hover:text-ink hover:underline" href="mailto:contact@tiibntick.com">contact@tiibntick.com</a></li>
            </ul>
          </div>
          <nav aria-label={tr('landing.footer.legal')} className="text-[13px]">
            <p className="mb-2 font-medium text-ink">{tr('landing.footer.legal')}</p>
            <ul className="space-y-1.5 text-mute">
              <li><Link className="hover:text-ink hover:underline" href="/legal/notice">{tr('app.mentions_legales')}</Link></li>
              <li><Link className="hover:text-ink hover:underline" href="/legal/terms">{tr('app.conditions_d_utilisation')}</Link></li>
              <li><Link className="hover:text-ink hover:underline" href="/legal/privacy">{tr('app.politique_de_confidentialite')}</Link></li>
              <li><Link className="hover:text-ink hover:underline" href="/legal/cookies">{tr('app.politique_de_cookies')}</Link></li>
            </ul>
          </nav>
          <a href="#top" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }) }} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'h-9 self-start')}>
            <ArrowUp aria-hidden />{tr('landing.nav.scroll_top')}
          </a>
        </div>
        <p className={cn(WRAP, 'mt-10 flex items-center gap-2 text-[12px] text-faint')}><PackageCheck size={13} aria-hidden />© {new Date().getFullYear()} TiiBnTick — Yowyob</p>
      </footer>
    </div>
  )
}
