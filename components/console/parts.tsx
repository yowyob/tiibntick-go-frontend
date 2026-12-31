'use client'

import { motion } from 'framer-motion'
import { Clock, MapPin, Navigation } from 'lucide-react'
import { useId, type ReactNode } from 'react'

import { Status, Tag } from '@/components/ui/status'
import { useT } from '@/context/I18nContext'
import { cn } from '@/lib/utils'

/** Annonce « devis » (Freelancer) ou « prix fixe » (Go). */
export const isQuoteAnnouncement = (a: { pricingMode?: string | null; platform?: string | null }) => a.pricingMode === 'QUOTE' || a.platform === 'FREELANCER'

/** Adresse lisible d'une annonce : « rue, ville ». */
export function placeLabel(addr: any, fallback = '—'): string {
  if (!addr) return fallback
  const line = addr.street || addr.description || addr.district
  // le Core remplace parfois la rue par la ville (adresse masquée) : on ne la dit pas deux fois
  const parts = [line, addr.city].filter(Boolean)
  return (parts.length === 2 && parts[0] === parts[1] ? parts.slice(1) : parts).join(', ') || fallback
}

export const formatAmount = (n: number | null | undefined) => (n == null ? '0' : Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' '))

/** Étiquette du mode de mise en relation : Go (bleu) ou Freelancer (accent). */
export function ModeTag({ quote }: { quote: boolean }) {
  const t = useT()
  return quote ? (
    <Tag className="border-accent/30 bg-accent-soft text-accent-strong">{t('freelancer.freelancer_devis_2')}</Tag>
  ) : (
    <Tag tone="info">{t('freelancer.go_prix_fixe_2')}</Tag>
  )
}

/** État d'une annonce : point de couleur + libellé traduit. */
export function AnnouncementState({ status }: { status?: string | null }) {
  const t = useT()
  const label = status === 'ASSIGNED' ? t('user.assigne')
    : status === 'PUBLISHED' ? t('user.publiee')
    : status === 'IN_NEGOTIATION' ? t('user.offres_recues')
    : status === 'COMPLETED' ? t('user.terminee')
    : status === 'CANCELLED' ? t('user.annulee')
    : t('user.non_publiee')
  return <Status value={status || 'DRAFT'} label={label} />
}

/** Pastille d'initiales. */
export function Avatar({ first, last, className }: { first?: string | null; last?: string | null; className?: string }) {
  const text = `${first?.charAt(0) ?? ''}${last?.charAt(0) ?? ''}`.toUpperCase() || '?'
  return (
    <span aria-hidden className={cn('grid size-10 shrink-0 place-items-center rounded-full border border-accent/20 bg-accent-soft text-[13px] font-semibold text-accent-strong', className)}>
      {text}
    </span>
  )
}

/** Trajet : retrait (point vert) relié à la livraison (point rouge). */
export function RouteLine({ from, to, className }: { from: string; to: string; className?: string }) {
  const t = useT()
  return (
    <ol className={cn('relative space-y-3 pl-6 text-[13.5px]', className)}>
      <span aria-hidden className="absolute bottom-3 left-[5px] top-3 w-px bg-line" />
      {[
        { label: t('freelancer.retrait').replace(/\s*:\s*$/, ''), value: from, dot: 'bg-ok' },
        { label: t('freelancer.livraison').replace(/\s*:\s*$/, ''), value: to, dot: 'bg-bad' },
      ].map((p) => (
        <li key={p.label} className="relative min-w-0">
          <span aria-hidden className={cn('absolute -left-6 top-[7px] size-[11px] rounded-full border-2 border-panel', p.dot)} />
          <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-faint">{p.label}</p>
          <p className="truncate text-ink">{p.value}</p>
        </li>
      ))}
    </ol>
  )
}

/** Ligne de chiffres : distance, durée, montant. */
export function Metrics({ distance, duration, amount, amountLabel, className }: { distance?: number | null; duration?: number | null; amount?: ReactNode; amountLabel?: ReactNode; className?: string }) {
  const t = useT()
  return (
    <div className={cn('flex items-center justify-between gap-3 border-t border-hair pt-3 text-[13px] text-mute tnum', className)}>
      <span className="inline-flex items-center gap-1.5"><Navigation size={14} aria-hidden />{distance != null ? t('expedition.routeexpedition.km', { toFixed: Number(distance).toFixed(1) }) : '—'}</span>
      <span className="inline-flex items-center gap-1.5"><Clock size={14} aria-hidden />{duration ? t('freelancer.min', { round: Math.round(Number(duration)) }) : '—'}</span>
      <span className="ml-auto text-right">
        {amount !== undefined ? <span className="font-serif text-[20px] leading-none text-ink">{amount}</span> : null}
        {amountLabel && <span className={cn('text-[12.5px] font-medium text-accent-strong', amount !== undefined && 'ml-2')}>{amountLabel}</span>}
      </span>
    </div>
  )
}

/** Filtre à segments : le fond actif glisse d'un choix à l'autre. */
export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: Array<{ id: T; label: ReactNode }>; label: string }) {
  const id = useId()
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap gap-0.5 rounded-lg border border-line bg-sunken p-0.5">
      {options.map((o) => {
        const active = o.id === value
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.id)}
            className={cn('relative rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-accent', active ? 'text-ink' : 'text-mute hover:text-ink')}
          >
            {active && <motion.span layoutId={id} className="absolute inset-0 rounded-md border border-line bg-panel shadow-sm" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
            <span className="relative">{o.label}</span>
          </button>
        )
      })}
    </div>
  )
}

/** Cartouche « livreur assigné » : initiales, nom, téléphone. */
export function CourierBadge({ first, last, phone, email }: { first?: string | null; last?: string | null; phone?: string | null; email?: string | null }) {
  const t = useT()
  return (
    <div className="flex items-center gap-3 rounded-lg border border-ok/25 bg-ok/[0.05] px-3 py-2.5">
      <Avatar first={first} last={last} className="size-9 border-ok/25 bg-ok/10 text-ok" />
      <div className="min-w-0 text-[13px]">
        <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-ok">{t('user.livreur_assigne')}</p>
        <p className="truncate font-medium text-ink">{first} {last}</p>
        {(phone || email) && <p className="truncate text-mute tnum">{[phone, email].filter(Boolean).join(' · ')}</p>}
      </div>
    </div>
  )
}

/** Lieu + icône, pour une ligne compacte. */
export function Place({ children }: { children: ReactNode }) {
  return <span className="inline-flex min-w-0 items-center gap-1.5 text-[13px] text-mute"><MapPin size={14} className="shrink-0 text-accent-strong" aria-hidden /><span className="truncate">{children}</span></span>
}
