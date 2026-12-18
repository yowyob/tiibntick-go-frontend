'use client'

import { Check, Copy } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'

import { useT } from '@/context/I18nContext'
import { copyText } from '@/lib/client/clipboard'
import { cn } from '@/lib/utils'

type Props = {
  /** Le code à copier (code de suivi, code de remise…). */
  value: string
  /** Nom de ce que l'on copie, lu par les lecteurs d'écran (« le code de suivi »). */
  what?: string
  /** Texte affiché au-dessus du code. */
  label?: ReactNode
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const SIZE = {
  sm: { box: 'gap-2 px-2 py-1', code: 'text-[12.5px]', hint: 'text-[11.5px]', icon: 13 },
  md: { box: 'gap-3 px-3 py-2', code: 'text-[15px]', hint: 'text-[12px]', icon: 14 },
  lg: { box: 'gap-4 px-5 py-4', code: 'text-[26px] sm:text-[30px]', hint: 'text-[12.5px]', icon: 16 },
}

/**
 * Un code qui se copie en cliquant dessus. La possibilité est dite en clair (« Copier », visible en permanence, pas
 * seulement au survol : sur un téléphone il n'y a pas de survol), le résultat l'est aussi (« Copié »), et un échec
 * n'est pas caché.
 */
export function CopyCode({ value, what, label, size = 'md', className }: Props) {
  const tr = useT()
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const s = SIZE[size]

  useEffect(() => () => clearTimeout(timer.current), [])

  async function copy() {
    const ok = await copyText(value)
    setState(ok ? 'copied' : 'failed')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setState('idle'), ok ? 2200 : 5000)
  }

  const subject = what ?? tr('ui.copy.the_code')
  return (
    <div className={cn('inline-flex max-w-full flex-col items-start gap-1.5', className)}>
      {label && <span className="text-[11.5px] font-medium uppercase tracking-[0.12em] text-faint">{label}</span>}
      <button
        type="button"
        onClick={copy}
        title={tr('ui.copy.click_to_copy')}
        aria-label={tr('ui.copy.aria', { what: subject, value })}
        data-copy-state={state}
        className={cn(
          'group inline-flex max-w-full items-center rounded-lg border bg-panel text-left transition-colors',
          state === 'copied' ? 'border-ok/40 bg-ok/5' : 'border-line hover:border-accent/60 hover:bg-accent-soft/50',
          s.box,
        )}
      >
        <span className={cn('min-w-0 break-all font-mono font-medium tracking-[0.04em] text-ink select-all', s.code)}>{value}</span>
        <span className={cn('inline-flex shrink-0 items-center gap-1.5 border-l border-hair pl-2.5 font-medium', s.hint, state === 'copied' ? 'text-ok' : state === 'failed' ? 'text-bad' : 'text-mute group-hover:text-accent-strong')}>
          {state === 'copied' ? <Check size={s.icon} aria-hidden /> : <Copy size={s.icon} aria-hidden />}
          {state === 'copied' ? tr('ui.copy.copied') : state === 'failed' ? tr('ui.copy.failed_short') : tr('ui.copy.copy')}
        </span>
      </button>
      {/* Annonce pour les lecteurs d'écran, et conseil quand le navigateur refuse la copie. */}
      <span role="status" aria-live="polite" className={cn('text-[12px]', state === 'failed' ? 'text-bad' : 'sr-only')}>
        {state === 'copied' ? tr('ui.copy.copied_announce', { what: subject }) : state === 'failed' ? tr('ui.copy.failed', { value }) : ''}
      </span>
    </div>
  )
}
