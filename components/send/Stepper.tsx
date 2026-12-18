'use client'

import { Check } from 'lucide-react'

import { useT } from '@/context/I18nContext'
import { STEPS, type StepId } from '@/lib/send/model'
import { cn } from '@/lib/utils'

/** Frise des étapes : on peut revenir sur une étape déjà franchie, pas sauter en avant. */
export function Stepper({ current, reached, onGo }: { current: StepId; reached: number; onGo: (s: StepId) => void }) {
  const tr = useT()
  const index = STEPS.indexOf(current)
  return (
    <nav aria-label={tr('send.steps.label')}>
      <ol className="flex items-center gap-2 overflow-x-auto pb-1">
        {STEPS.map((s, i) => {
          const done = i < index
          const here = i === index
          const reachable = i <= reached
          return (
            <li key={s} className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                disabled={!reachable || here}
                aria-current={here ? 'step' : undefined}
                onClick={() => onGo(s)}
                className={cn('flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] transition-colors', here ? 'font-medium text-ink' : done ? 'text-mute hover:bg-sunken hover:text-ink' : 'text-faint', !reachable && 'cursor-not-allowed')}
              >
                <span className={cn('flex size-6 items-center justify-center rounded-full border text-[11.5px] font-medium tnum', here ? 'border-accent bg-accent-strong text-accent-ink' : done ? 'border-ok/40 bg-ok/10 text-ok' : 'border-line text-faint')}>
                  {done ? <Check size={12} aria-hidden /> : i + 1}
                </span>
                <span className="hidden sm:inline">{tr(`send.steps.${s}`)}</span>
              </button>
              {i < STEPS.length - 1 && <span className="h-px w-4 bg-line sm:w-8" aria-hidden />}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
