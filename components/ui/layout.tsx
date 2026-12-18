'use client'

import { motion } from 'framer-motion'
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import type { ReactNode } from 'react'

import { EASE } from '@/components/motion/primitives'
import { cn } from '@/lib/utils'

/** En-tête de page : sur-titre, titre en serif, description, actions. */
export function PageHeader({ eyebrow, title, description, actions, className, level = 1 }: { eyebrow?: ReactNode; title: ReactNode; description?: ReactNode; actions?: ReactNode; className?: string; /** 2 = titre de section dans une page qui en compte déjà un. */ level?: 1 | 2 }) {
  const Heading = level === 1 ? 'h1' : 'h2'
  return (
    <header className={cn('rise mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-4', className)}>
      <div className="min-w-0 max-w-2xl">
        {eyebrow && <p className="mb-2 text-[11.5px] font-medium uppercase tracking-[0.14em] text-faint">{eyebrow}</p>}
        <Heading className={cn('font-serif leading-[1.08] tracking-[-0.01em] text-ink', level === 1 ? 'text-[34px] sm:text-[38px]' : 'text-[26px] sm:text-[28px]')}>{title}</Heading>
        {description && <p className="mt-3 text-[14px] leading-relaxed text-mute">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}

/** Bloc de contenu : filet fin, titre, actions. */
export function Panel({ title, description, actions, children, className, flush, index = 0 }: { title?: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; flush?: boolean; index?: number }) {
  return (
    <motion.section
      className={cn('rounded-xl border border-line bg-panel transition-colors duration-300 hover:border-line/80', className)}
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -6% 0px' }}
      transition={{ duration: 0.5, delay: Math.min(index, 6) * 0.05, ease: EASE }}
    >
      {(title || actions) && (
        <div className="flex items-start justify-between gap-4 border-b border-hair px-5 py-4">
          <div className="min-w-0">
            {title && <h2 className="text-[14.5px] font-semibold tracking-[-0.005em] text-ink">{title}</h2>}
            {description && <p className="mt-0.5 text-[13px] leading-snug text-mute">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={flush ? '' : 'p-5'}>{children}</div>
    </motion.section>
  )
}

export function Stat({ label, value, hint, index = 0, accent }: { label: ReactNode; value: ReactNode; hint?: ReactNode; index?: number; accent?: boolean }) {
  return (
    <motion.div className="px-5 py-4" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, delay: index * 0.07, ease: EASE }}>
      <p className="text-[12px] font-medium uppercase tracking-[0.1em] text-faint">{label}</p>
      <p className={cn('tnum mt-2 font-serif text-[36px] leading-none tracking-[-0.02em]', accent ? 'text-accent-strong' : 'text-ink')}>{value}</p>
      {hint && <p className="mt-2 text-[12.5px] text-mute">{hint}</p>}
    </motion.div>
  )
}

export function StatRow({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 divide-x divide-hair overflow-hidden rounded-xl border border-line bg-panel lg:grid-cols-4 [&>*:nth-child(n+3)]:border-t [&>*:nth-child(n+3)]:border-hair lg:[&>*:nth-child(n+3)]:border-t-0">{children}</div>
}

export function Notice({ tone = 'info', title, children, action }: { tone?: 'info' | 'warn' | 'ok' | 'bad'; title?: ReactNode; children?: ReactNode; action?: ReactNode }) {
  const Icon = tone === 'ok' ? CheckCircle2 : tone === 'info' ? Info : AlertTriangle
  const styles = {
    info: 'border-info/20 bg-info/[0.05] text-info',
    warn: 'border-warn/25 bg-warn/[0.06] text-warn',
    ok: 'border-ok/20 bg-ok/[0.05] text-ok',
    bad: 'border-bad/25 bg-bad/[0.05] text-bad',
  }[tone]
  return (
    <div className={cn('flex items-start gap-3 rounded-xl border px-4 py-3.5', styles)} role={tone === 'bad' || tone === 'warn' ? 'alert' : 'status'}>
      <Icon size={16} className="mt-0.5 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 text-[13.5px] leading-relaxed">
        {title && <p className="font-medium text-ink">{title}</p>}
        {children && <div className={cn(title && 'mt-0.5', 'text-mute')}>{children}</div>}
      </div>
      {action}
    </div>
  )
}

export function DescriptionList({ items, className }: { items: Array<{ label: ReactNode; value: ReactNode }>; className?: string }) {
  return (
    <dl className={cn('grid grid-cols-[minmax(100px,150px)_1fr] gap-x-5 gap-y-3 text-[13.5px]', className)}>
      {items.map((it, i) => (
        <div key={i} className="contents">
          <dt className="text-faint">{it.label}</dt>
          <dd className="min-w-0 break-words text-ink">{it.value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <span className={cn('skeleton block h-4', className)} aria-hidden />
}

export function EmptyState({ icon, title, children, action, className }: { icon?: ReactNode; title: ReactNode; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-12 text-center', className)}>
      {icon && <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full border border-line bg-sunken text-faint">{icon}</div>}
      <p className="font-serif text-[22px] leading-tight text-ink">{title}</p>
      {children && <p className="mt-1.5 max-w-sm text-[13.5px] leading-relaxed text-mute">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
