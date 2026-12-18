import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion'
import { Check, CheckCheck, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'

import { useT } from '@/context/I18nContext'

import { EASE, Reveal, Spotlight, Stagger, StaggerItem } from '@/components/motion/primitives'
import { Tag } from '@/components/ui/status'
import { cn } from '@/lib/utils'

/** Largeur de page : suit l'écran jusqu'aux très grands moniteurs, avec des marges qui grandissent. */
export const WRAP = 'mx-auto w-full max-w-[1760px] px-5 sm:px-8 xl:px-14 2xl:px-20'

export type Tone = 'info' | 'accent' | 'warn'

const TONE = {
  info: { dot: 'border-info/40 bg-info/10 text-info', note: 'border-info/25 bg-info/[0.05]', tag: 'info' as const },
  accent: { dot: 'border-accent/40 bg-accent-soft text-accent-strong', note: 'border-accent/30 bg-accent-soft/50', tag: 'neutral' as const },
  warn: { dot: 'border-warn/40 bg-warn/10 text-warn', note: 'border-warn/30 bg-warn/[0.06]', tag: 'warn' as const },
}

export function Block({ id, badge, title, intro, tinted, children }: { id?: string; badge: string; title: string; intro?: ReactNode; tinted?: boolean; children: ReactNode }) {
  return (
    <section id={id} className={cn('relative scroll-mt-16 py-20 sm:py-28', tinted && 'border-y border-hair bg-sunken/50')}>
      <div className={WRAP}>
        <div className="grid items-end gap-6 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
          <Reveal>
            <p className="inline-flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-[0.16em] text-faint"><span className="h-px w-8 bg-accent" />{badge}</p>
            <h2 className="mt-3 font-serif text-[36px] leading-[1.05] tracking-[-0.01em] text-ink sm:text-[52px] xl:text-[60px]">{title}</h2>
          </Reveal>
          {intro && <Reveal delay={0.1}><p className="text-[15.5px] leading-relaxed text-mute xl:text-[17px] [&_strong]:font-semibold [&_strong]:text-ink">{intro}</p></Reveal>}
        </div>
        <div className="mt-12 space-y-10 sm:mt-16 sm:space-y-14">{children}</div>
      </div>
    </section>
  )
}

export function Concepts({ items }: { items: Array<{ icon: LucideIcon; title: string; text: string }> }) {
  return (
    <Stagger className="grid gap-4 md:grid-cols-3 xl:gap-6">
      {items.map(({ icon: Icon, title, text }, i) => (
        <StaggerItem key={title}>
          <Spotlight className="h-full">
            <div className="p-6 xl:p-8">
              <div className="flex items-center justify-between">
                <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-sunken text-mute transition-colors duration-300 group-hover/spot:border-accent/40 group-hover/spot:bg-accent-soft group-hover/spot:text-accent-strong"><Icon size={20} aria-hidden /></span>
                <span className="font-mono text-[12px] text-faint tnum">0{i + 1}</span>
              </div>
              <h3 className="mt-5 text-[17px] font-semibold text-ink">{title}</h3>
              <p className="mt-2 text-[14px] leading-relaxed text-mute">{text}</p>
            </div>
          </Spotlight>
        </StaggerItem>
      ))}
    </Stagger>
  )
}

export function Steps({ tone, steps }: { tone: Tone; steps: Array<{ title: string; text: string }> }) {
  return (
    <Stagger tag="ol" gap={0.08} className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
      {steps.map((s, i) => (
        <StaggerItem tag="li" key={s.title} className="flex gap-3">
          <span className={cn('mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border text-[12px] font-semibold tnum', TONE[tone].dot)}>{i + 1}</span>
          <div className="min-w-0">
            <p className="text-[14px] font-medium text-ink">{s.title}</p>
            <p className="text-[13.5px] leading-relaxed text-mute">{s.text}</p>
          </div>
        </StaggerItem>
      ))}
    </Stagger>
  )
}

export function Note({ tone, icon: Icon, title, children }: { tone: Tone; icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <div className={cn('rounded-lg border p-4 text-[13.5px] leading-relaxed text-mute [&_em]:text-ink [&_strong]:text-ink', TONE[tone].note)}>
      <p className="mb-1 flex items-center gap-2 font-medium text-ink"><Icon size={15} aria-hidden />{title}</p>
      {children}
    </div>
  )
}

export function Column({ tone, tag, caption, title, lead, text, children }: { tone: Tone; tag: string; caption: string; title: string; lead?: string; text: ReactNode; children: ReactNode }) {
  return (
    <Reveal className="h-full">
      <Spotlight className="h-full" lift={4}>
        <article className="flex h-full flex-col">
          <header className={cn('border-b border-line px-6 py-6 xl:px-8', TONE[tone].note)}>
            <div className="mb-3 flex items-center gap-2.5">
              <Tag tone={TONE[tone].tag}>{tag}</Tag>
              <span className="text-[12px] font-medium text-mute">{caption}</span>
            </div>
            <h3 className="font-serif text-[28px] leading-tight text-ink xl:text-[34px]">{title}</h3>
            {lead && <p className="mt-2 text-[14px] text-mute">{lead}</p>}
          </header>
          <div className="flex-1 space-y-6 p-6 xl:p-8">
            <p className="text-[14px] leading-relaxed text-mute [&_strong]:text-ink">{text}</p>
            {children}
          </div>
        </article>
      </Spotlight>
    </Reveal>
  )
}

export function Tags({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((t) => <li key={t}><Tag>{t}</Tag></li>)}
    </ul>
  )
}

export function CompareTable({ head, rows, tones }: { head: [string, string, string]; rows: Array<[string, ReactNode, ReactNode]>; tones: [Tone, Tone] }) {
  const cls = { info: 'text-info', accent: 'text-accent-strong', warn: 'text-warn' }
  return (
    <Reveal className="overflow-x-auto rounded-xl border border-line bg-panel">
      <table className="w-full min-w-[640px] text-left text-[13.5px]">
        <thead>
          <tr className="border-b border-line bg-sunken/70">
            <th scope="col" className="w-[28%] px-4 py-3 font-semibold text-ink">{head[0]}</th>
            <th scope="col" className={cn('w-[36%] px-4 py-3 font-semibold', cls[tones[0]])}>{head[1]}</th>
            <th scope="col" className={cn('w-[36%] px-4 py-3 font-semibold', cls[tones[1]])}>{head[2]}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-hair">
          {rows.map(([k, a, b]) => (
            <tr key={k} className="hover:bg-sunken/40">
              <th scope="row" className="px-4 py-3 font-medium text-ink">{k}</th>
              <td className="px-4 py-3 text-mute">{a}</td>
              <td className="px-4 py-3 text-mute">{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Reveal>
  )
}

export type Line = { side: 'left' | 'right'; who: string; text: ReactNode }

/** Durée d'« écriture » d'une réplique : proportionnelle à sa longueur, bornée. */
const typingMs = (text: ReactNode) => Math.min(1500, Math.max(650, (typeof text === 'string' ? text.length : 60) * 24))

/**
 * Lecture d'une conversation comme dans une messagerie instantanée : la personne « écrit… », le message arrive, la
 * suivante répond. Se met en pause hors de l'écran, boucle après une pause, et montre tout d'un coup si l'utilisateur
 * a demandé moins d'animations.
 */
function useChatPlayback(count: number, active: boolean, still: boolean) {
  const [k, setK] = useState(0)
  useEffect(() => {
    if (still || !active) return
    const last = count * 2
    const wait = k >= last ? 5200 : k % 2 === 0 ? 900 : 1000
    const id = setTimeout(() => setK((v) => (v >= last ? 0 : v + 1)), wait)
    return () => clearTimeout(id)
  }, [k, count, active, still])
  if (still) return { shown: count, typing: null as number | null }
  return { shown: Math.min(count, Math.ceil(k / 2)), typing: k % 2 === 0 && k < count * 2 ? k / 2 : null }
}

function Avatar({ name, tone }: { name: string; tone: Tone }) {
  return (
    <span aria-hidden className={cn('grid size-7 shrink-0 place-items-center rounded-full border text-[11px] font-semibold', TONE[tone].dot)}>
      {name.trim().charAt(0).toUpperCase()}
    </span>
  )
}

function TypingBubble({ side, tone }: { side: 'left' | 'right'; tone: Tone }) {
  return (
    <div className={cn('inline-flex items-center gap-1 rounded-2xl border px-3.5 py-3', side === 'right' ? 'rounded-br-md border-line bg-sunken' : cn('rounded-bl-md', TONE[tone].note))}>
      {[0, 1, 2].map((i) => (
        <motion.span key={i} className="size-1.5 rounded-full bg-faint" animate={{ y: [0, -4, 0], opacity: [0.4, 1, 0.4] }} transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }} />
      ))}
    </div>
  )
}

export function Chat({ tag, tone, lines }: { tag: string; tone: Tone; lines: Line[] }) {
  const t = useT()
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { margin: '0px 0px -15% 0px' })
  const reduce = useReducedMotion()
  const { shown, typing } = useChatPlayback(lines.length, inView, !!reduce)
  const people = [...new Set(lines.map((l) => l.who))]
  const row = (l: Line, i: number, ghost = false) => (
    <div key={i} className={cn('flex items-end gap-2', l.side === 'right' && 'flex-row-reverse')}>
      <Avatar name={l.who} tone={l.side === 'right' ? 'info' : tone} />
      <div className={cn('flex max-w-[80%] flex-col gap-1', l.side === 'right' ? 'items-end' : 'items-start')}>
        <span className="text-[11px] font-medium text-faint">{l.who}</span>
        <p className={cn('rounded-2xl border px-3.5 py-2.5 text-[13.5px] leading-relaxed text-mute [&_strong]:text-ink', l.side === 'right' ? 'rounded-br-md border-line bg-sunken' : cn('rounded-bl-md', TONE[tone].note))}>{l.text}</p>
        {!ghost && <Receipt read={i < shown - 1} mine={l.side === 'right'} />}
      </div>
    </div>
  )
  return (
    <Reveal>
      <div ref={ref} className="overflow-hidden rounded-xl border border-line bg-panel">
        <div className="flex items-center gap-3 border-b border-line bg-sunken/60 px-5 py-3">
          <span className="flex -space-x-2">{people.map((p, i) => <Avatar key={p} name={p} tone={i === 0 ? tone : 'info'} />)}</span>
          <Tag tone={TONE[tone].tag}>{tag}</Tag>
          <span className="ml-auto inline-flex items-center gap-1.5 text-[11.5px] text-mute"><span className="size-1.5 animate-pulse rounded-full bg-ok" />{t('landing.chat.online')}</span>
        </div>
        <ul className="sr-only">{lines.map((l, i) => <li key={i}>{l.who} : {l.text}</li>)}</ul>
        {/* La copie invisible réserve la hauteur finale : la fenêtre ne saute pas quand les messages arrivent. */}
        <div aria-hidden className="grid p-5 xl:p-7 [&>*]:col-start-1 [&>*]:row-start-1">
          <div className="invisible space-y-3.5">{lines.map((l, i) => row(l, i, true))}</div>
          <div className="space-y-3.5">
            <AnimatePresence initial={false} mode="popLayout">
              {lines.slice(0, shown).map((l, i) => (
                <motion.div
                  key={i}
                  layout
                  initial={{ opacity: 0, y: 18, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, transition: { duration: 0.25 } }}
                  transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                  style={{ transformOrigin: l.side === 'right' ? 'bottom right' : 'bottom left' }}
                >
                  {row(l, i)}
                </motion.div>
              ))}
              {typing !== null && (
                <motion.div key={`typing-${typing}`} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.12 } }} className={cn('flex items-end gap-2', lines[typing].side === 'right' && 'flex-row-reverse')}>
                  <Avatar name={lines[typing].who} tone={lines[typing].side === 'right' ? 'info' : tone} />
                  <TypingBubble side={lines[typing].side} tone={tone} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </Reveal>
  )
}

/** Coches d'accusé de lecture : une pour « envoyé », deux (bleues) une fois la réponse arrivée. */
function Receipt({ read, mine }: { read: boolean; mine: boolean }) {
  if (!mine) return null
  return (
    <motion.span initial={false} animate={{ color: read ? 'var(--info)' : 'var(--faint)' }} className="inline-flex">
      {read ? <CheckCheck size={14} aria-hidden /> : <Check size={14} aria-hidden />}
    </motion.span>
  )
}
