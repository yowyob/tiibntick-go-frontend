'use client'

import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'

import LanguageSwitcher from '@/components/LanguageSwitcher'
import { AppLauncher } from '@/components/shell/AppLauncher'
import { ThemeToggle } from '@/components/theme-toggle'
import { Brand } from '@/components/ui/brand'
import { useT } from '@/context/I18nContext'

/** Barre du haut commune : marque, retour éventuel, langue et thème. `children` = actions propres à l'écran. */
export function AppBar({ back, children, leading }: { back?: { href: string; label: string }; children?: ReactNode; leading?: ReactNode }) {
  const tr = useT()
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/90 backdrop-blur supports-[backdrop-filter]:bg-paper/80">
      <div className="flex h-14 items-center gap-3 px-4 sm:px-6">
        {leading}
        <Link href="/" aria-label={tr('shell.home')} className="rounded-md"><Brand /></Link>
        {back && (
          <Link href={back.href} className="ml-2 hidden items-center gap-1.5 rounded-md px-2 py-1 text-[13px] text-mute transition-colors hover:bg-sunken hover:text-ink sm:inline-flex">
            <ArrowLeft size={14} aria-hidden />
            {back.label}
          </Link>
        )}
        <div className="ml-auto flex items-center gap-1.5">
          {children}
          <AppLauncher />
          <LanguageSwitcher />
          <ThemeToggle />
        </div>
      </div>
    </header>
  )
}
