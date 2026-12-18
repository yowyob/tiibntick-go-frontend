'use client'

import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion'
import { Check, KeyRound, PackageCheck, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { useT } from '@/context/I18nContext'
import { cn } from '@/lib/utils'

/** Un exemple par étape (illustratif) : le code du retrait, puis celui de la livraison. */
const CODES = ['4821', '7350'] as const
type Phase = 'roll' | 'locked' | 'ok' | 'travel'

/** Chiffre qui défile puis se verrouille : ressaut à l'arrêt, halo d'accent. */
function Digit({ value, locked, index }: { value: string; locked: boolean; index: number }) {
  const [shown, setShown] = useState(value)
  useEffect(() => {
    if (locked) { setShown(value); return }
    const id = setInterval(() => setShown(String(Math.floor(Math.random() * 10))), 70)
    return () => clearInterval(id)
  }, [locked, value])
  return (
    <motion.span
      key={locked ? 'locked' : 'roll'}
      initial={locked ? { scale: 1.35, y: -6 } : false}
      animate={{ scale: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 520, damping: 16, delay: index * 0.02 }}
      className={cn(
        'relative grid h-16 w-12 place-items-center overflow-hidden rounded-xl border font-mono text-[34px] font-semibold tnum transition-colors duration-300 sm:h-20 sm:w-14 sm:text-[42px]',
        locked ? 'border-accent bg-accent-soft text-accent-strong shadow-[0_0_28px_-6px_var(--accent)]' : 'border-line bg-sunken text-faint',
      )}
    >
      {!locked && <span aria-hidden className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-paper/50 to-transparent" />}
      {shown}
    </motion.span>
  )
}

/** Éclat de validation : anneaux qui s'élargissent et points qui s'éparpillent. */
function Burst() {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center">
      {[0, 1].map((i) => (
        <motion.span key={i} className="absolute size-10 rounded-full border-2 border-ok" initial={{ scale: 0.6, opacity: 0.8 }} animate={{ scale: 3.6, opacity: 0 }} transition={{ duration: 1.1, delay: i * 0.25, ease: 'easeOut' }} />
      ))}
      {Array.from({ length: 10 }).map((_, i) => {
        const a = (i / 10) * Math.PI * 2
        return <motion.span key={i} className={cn('absolute size-1.5 rounded-full', i % 2 ? 'bg-accent' : 'bg-ok')} initial={{ x: 0, y: 0, opacity: 1 }} animate={{ x: Math.cos(a) * 70, y: Math.sin(a) * 70, opacity: 0, scale: 0.4 }} transition={{ duration: 0.9, ease: 'easeOut' }} />
      })}
    </span>
  )
}

/**
 * Cadre « Codes de remise » : les chiffres défilent puis se verrouillent un à un, le code est validé (éclat), le colis
 * file du retrait vers la livraison, puis le deuxième code est saisi à son tour. Boucle tant que le cadre est visible ;
 * figé sur l'état validé si l'utilisateur réduit les animations.
 */
export function CodeVisual() {
  const t = useT()
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { margin: '0px 0px -10% 0px' })
  const reduce = useReducedMotion()
  const [stage, setStage] = useState(0)
  const [phase, setPhase] = useState<Phase>('roll')
  const [locked, setLocked] = useState(0)

  useEffect(() => {
    if (reduce || !inView) return
    let id: ReturnType<typeof setTimeout>
    if (phase === 'roll') id = setTimeout(() => (locked >= 4 ? setPhase('locked') : setLocked((n) => n + 1)), locked === 0 ? 1300 : 520)
    else if (phase === 'locked') id = setTimeout(() => setPhase('ok'), 350)
    else if (phase === 'ok') id = setTimeout(() => setPhase('travel'), 1700)
    else id = setTimeout(() => { setStage((s) => (s + 1) % 2); setLocked(0); setPhase('roll') }, 1500)
    return () => clearTimeout(id)
  }, [phase, locked, inView, reduce])

  const settled = reduce ? 4 : locked
  const validated = reduce || phase === 'ok' || phase === 'travel'
  const atEnd = reduce ? true : stage === 1 || phase === 'travel'
  const label = stage === 0 ? t('landing.codes.pickup') : t('landing.codes.delivery')

  return (
    <div ref={ref} aria-hidden className="relative isolate overflow-hidden rounded-2xl border border-line bg-paper/70 p-5 sm:p-7">
      {/* Anneaux qui pulsent derrière le code, et un balayage lumineux pendant le défilement. */}
      <span className="pointer-events-none absolute inset-0 -z-10 grid place-items-center">
        {[0, 1, 2].map((i) => (
          <motion.span key={i} className="absolute size-40 rounded-full border border-accent/30" animate={{ scale: [0.7, 2.4], opacity: [0.5, 0] }} transition={{ duration: 3.6, repeat: Infinity, delay: i * 1.2, ease: 'easeOut' }} />
        ))}
      </span>
      {phase === 'roll' && !reduce && (
        <motion.span className="pointer-events-none absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-accent/20 to-transparent" initial={{ x: '-30%' }} animate={{ x: '420%' }} transition={{ duration: 1.6, repeat: Infinity, ease: 'linear' }} />
      )}

      <div className="flex items-center justify-between gap-3">
        <AnimatePresence mode="wait" initial={false}>
          <motion.p key={stage} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }} className="inline-flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.12em] text-mute">
            <motion.span animate={{ rotate: validated ? 0 : [-14, 14, -14] }} transition={validated ? { type: 'spring', stiffness: 300 } : { duration: 0.8, repeat: Infinity }} className="inline-flex text-accent-strong"><KeyRound size={15} /></motion.span>
            {label}
          </motion.p>
        </AnimatePresence>
        <span className="rounded border border-line px-1.5 py-0.5 text-[11px] text-faint">{t('landing.scene.example')}</span>
      </div>

      <div className="relative mt-5 flex items-center justify-center gap-2 sm:gap-3">
        {CODES[stage].split('').map((d, i) => <Digit key={`${stage}-${i}`} value={d} locked={i < settled} index={i} />)}
        <AnimatePresence>
          {validated && (
            <motion.span key="ok" initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 18 }} className="relative ml-1 grid size-11 place-items-center rounded-full bg-ok text-white shadow-lg sm:ml-2 sm:size-12">
              <Check size={22} strokeWidth={3} />
              {!reduce && <Burst />}
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      <div className="mt-4 flex h-6 items-center justify-center">
        <AnimatePresence mode="wait" initial={false}>
          {validated ? (
            <motion.p key="v" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ok"><ShieldCheck size={15} />{t('landing.codes.validated')}</motion.p>
          ) : (
            <motion.p key="h" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-[12px] text-faint">{t('landing.codes.hint')}</motion.p>
          )}
        </AnimatePresence>
      </div>

      {/* Trajet : le colis file du retrait vers la livraison une fois le premier code validé. */}
      <div className="relative mx-3 mt-6 h-8">
        <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-line" />
        <motion.span className="absolute left-0 top-1/2 h-0.5 -translate-y-1/2 rounded bg-accent" initial={false} animate={{ width: atEnd ? '100%' : '0%' }} transition={{ duration: reduce ? 0 : 1.3, ease: 'easeInOut' }} />
        {[0, 1].map((i) => (
          <motion.span key={i} className={cn('absolute top-1/2 size-3 -translate-y-1/2 rounded-full border-2 bg-panel', i === 0 ? 'left-0' : 'right-0')} animate={{ borderColor: i === 0 || atEnd ? 'var(--accent)' : 'var(--line)', scale: i === 0 && phase === 'ok' && stage === 0 ? [1, 1.6, 1] : 1 }} transition={{ duration: 0.5 }} />
        ))}
        <motion.span className="absolute top-1/2 grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-ink text-paper shadow-lg" initial={false} animate={{ left: atEnd ? '100%' : '0%' }} transition={{ duration: reduce ? 0 : 1.3, ease: 'easeInOut' }}>
          <PackageCheck size={15} />
        </motion.span>
      </div>
    </div>
  )
}
