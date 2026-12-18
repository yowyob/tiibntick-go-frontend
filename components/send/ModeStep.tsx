'use client'

import { Check, Gauge, MessagesSquare } from 'lucide-react'

import { useT } from '@/context/I18nContext'
import type { SendMode } from '@/lib/send/model'
import { cn } from '@/lib/utils'

const MODES: Array<{ id: SendMode; icon: typeof Gauge }> = [
  { id: 'go', icon: Gauge },
  { id: 'freelancer', icon: MessagesSquare },
]

/** Premier choix : comment trouver le livreur. Deux cartes, une phrase d'effet, la conséquence écrite. */
export function ModeStep({ value, onChange }: { value: SendMode | null; onChange: (m: SendMode) => void }) {
  const tr = useT()
  return (
    <div role="radiogroup" aria-label={tr('send.mode.title')} className="grid gap-3 md:grid-cols-2">
      {MODES.map(({ id, icon: Icon }) => {
        const on = value === id
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(id)}
            className={cn('group flex flex-col gap-4 rounded-xl border p-5 text-left transition-colors', on ? 'border-accent bg-accent-soft/60' : 'border-line bg-panel hover:border-faint/60 hover:bg-sunken/60')}
          >
            <div className="flex items-start justify-between gap-3">
              <span className={cn('flex size-10 items-center justify-center rounded-lg border', on ? 'border-accent/50 bg-panel text-accent-strong' : 'border-line bg-sunken text-mute')}>
                <Icon size={19} aria-hidden />
              </span>
              <span className={cn('flex size-5 items-center justify-center rounded-full border', on ? 'border-accent bg-accent-strong text-accent-ink' : 'border-line')} aria-hidden>
                {on && <Check size={12} />}
              </span>
            </div>
            <div>
              <p className="font-serif text-[22px] leading-tight text-ink">{tr(`send.mode.${id}.title`)}</p>
              <p className="mt-1 text-[13.5px] leading-relaxed text-mute">{tr(`send.mode.${id}.text`)}</p>
            </div>
            <ul className="space-y-1.5 text-[13px] text-mute">
              {[1, 2, 3].map((n) => (
                <li key={n} className="flex gap-2"><Check size={14} className="mt-0.5 shrink-0 text-ok" aria-hidden />{tr(`send.mode.${id}.point${n}`)}</li>
              ))}
            </ul>
          </button>
        )
      })}
    </div>
  )
}
