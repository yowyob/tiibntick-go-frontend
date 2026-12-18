'use client'

import type { ReactNode } from 'react'

import { Reveal } from '@/components/motion/primitives'

/** Section numérotée d'un document légal : apparaît au défilement, filet d'accent à gauche. */
export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Reveal y={20}>
      <section className="rounded-xl border border-line bg-panel p-6 transition-colors duration-300 hover:border-accent/40 sm:p-8">
        <h2 className="mb-4 flex items-center gap-3 font-serif text-[22px] leading-tight text-ink">
          <span aria-hidden className="h-6 w-1 rounded-full bg-accent" />
          {title}
        </h2>
        {children}
      </section>
    </Reveal>
  )
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mb-5">
      <h3 className="mb-2 text-[15px] font-semibold text-ink">{title}</h3>
      {children}
    </div>
  )
}

export function Callout({ children }: { children: ReactNode }) {
  return <div className="mt-5 rounded-lg border border-warn/30 bg-warn/[0.06] p-4 text-[13.5px] leading-relaxed text-mute [&_strong]:text-ink">{children}</div>
}
