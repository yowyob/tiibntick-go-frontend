'use client'

import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'
import { AppBar } from './AppBar'

/** Page à contenu unique (assistant, suivi) : barre du haut, puis une colonne centrée. */
export function FocusShell({ back, width = 'max-w-5xl', children, actions }: { back?: { href: string; label: string }; width?: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="min-h-screen bg-paper">
      <AppBar back={back}>{actions}</AppBar>
      <main className={cn('mx-auto w-full px-4 py-8 sm:px-6 sm:py-10', width)}>{children}</main>
    </div>
  )
}
