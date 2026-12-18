'use client'

import { motion } from 'framer-motion'
import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

import LanguageSwitcher from '@/components/LanguageSwitcher'
import { ScrollProgress } from '@/components/motion/primitives'
import { ThemeToggle } from '@/components/theme-toggle'
import { Brand } from '@/components/ui/brand'
import { useT } from '@/context/I18nContext'
import { cn } from '@/lib/utils'

/** Coque des pages légales : en-tête de la console, onglets entre documents, pied de page. */
export function LegalShell({ children }: { children: React.ReactNode }) {
  const tr = useT()
  const pathname = usePathname()
  const tabs = [
    { href: '/legal/notice', label: tr('app.mentions_legales') },
    { href: '/legal/terms', label: tr('legal_shell.cgu') },
    { href: '/legal/privacy', label: tr('app.confidentialite') },
    { href: '/legal/cookies', label: tr('legal_shell.cookies_publicites') },
  ]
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
              <span className="hidden sm:inline">{tr('legal_shell.retour_a_l_accueil')}</span>
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-[1760px] px-5 py-10 sm:px-8 xl:px-14 lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-14">
        <nav aria-label={tr('landing.footer.legal')} className="mb-8 lg:sticky lg:top-24 lg:mb-0 lg:self-start">
          <p className="mb-3 hidden text-[11.5px] font-medium uppercase tracking-[0.16em] text-faint lg:block">{tr('landing.footer.legal')}</p>
          <ul className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
            {tabs.map((tab) => {
              const on = pathname === tab.href
              return (
                <li key={tab.href} className="shrink-0">
                  <Link href={tab.href} aria-current={on ? 'page' : undefined} className={cn('relative block whitespace-nowrap rounded-lg px-3.5 py-2 text-[13.5px] transition-colors', on ? 'font-medium text-ink' : 'text-mute hover:bg-sunken hover:text-ink')}>
                    {on && <motion.span layoutId="legal-active" className="absolute inset-0 -z-0 rounded-lg border border-line bg-panel" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />}
                    <span className="relative">{tab.label}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
        <main className="min-w-0 max-w-5xl">{children}</main>
      </div>

      <footer className="border-t border-line">
        <p className="mx-auto w-full max-w-[1760px] px-5 py-6 text-center text-[13px] text-mute sm:px-8 xl:px-14">{tr('legal_shell.2026_tiibntick_un_systeme_yowyob')}</p>
      </footer>
    </div>
  )
}
