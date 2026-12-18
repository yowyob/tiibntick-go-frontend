'use client'

import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

export type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'neutral'

/** Ton d'un statut du Core (colis, livraison, annonce, paiement). Inconnu = neutre. */
const TONES: Record<string, Tone> = {
  ACTIVE: 'ok', APPROVED: 'ok', VERIFIED: 'ok', DELIVERED: 'ok', COMPLETED: 'ok', RELEASED: 'ok', PAID: 'ok', SUCCESS: 'ok', SENT: 'ok',
  PUBLISHED: 'ok', AVAILABLE: 'ok', ACCEPTED: 'ok', DONE: 'ok', CONFIRMED: 'ok',
  PENDING: 'warn', HELD: 'warn', SUSPENDED: 'warn', DRAFT: 'warn', IN_TRANSIT: 'warn', IN_PROGRESS: 'warn', ASSIGNED: 'warn', PICKED_UP: 'warn',
  IN_NEGOTIATION: 'warn', AT_RELAY_HUB: 'warn', SUBMITTED: 'warn', RETURN_REQUESTED: 'warn', RETURN_IN_TRANSIT: 'warn', UNDER_DISPUTE: 'warn',
  REJECTED: 'bad', REVOKED: 'bad', FAILED: 'bad', CANCELLED: 'bad', CANCELED: 'bad', EXPIRED: 'bad', DELIVERY_FAILED: 'bad', LOST: 'bad', DAMAGED: 'bad', ERROR: 'bad',
}

const DOT: Record<Tone, string> = { ok: 'bg-ok', warn: 'bg-warn', bad: 'bg-bad', info: 'bg-info', neutral: 'bg-faint' }

export function toneOf(value: unknown): Tone {
  return TONES[String(value ?? '').toUpperCase()] ?? 'neutral'
}

/** Statut : un point de couleur et un libellé, sans pastille lourde. `label` = texte déjà traduit. */
export function Status({ value, tone, label }: { value: unknown; tone?: Tone; label: ReactNode }) {
  if (value === null || value === undefined || value === '') return <span className="text-faint">—</span>
  const resolved = tone ?? toneOf(value)
  return (
    <span className={cn('inline-flex items-center gap-2 text-[13px]', resolved === 'neutral' ? 'text-mute' : 'text-ink')}>
      <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', DOT[resolved])} aria-hidden />
      {label}
    </span>
  )
}

/** Petite étiquette (type, mode, rôle). */
export function Tag({ children, tone = 'neutral', className }: { children: ReactNode; tone?: Tone; className?: string }) {
  const styles: Record<Tone, string> = {
    neutral: 'border-line bg-panel text-mute',
    ok: 'border-ok/25 bg-ok/5 text-ok',
    warn: 'border-warn/30 bg-warn/5 text-warn',
    bad: 'border-bad/25 bg-bad/5 text-bad',
    info: 'border-info/25 bg-info/5 text-info',
  }
  return <span className={cn('inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11.5px] font-medium leading-none', styles[tone], className)}>{children}</span>
}
