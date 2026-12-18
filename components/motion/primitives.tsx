'use client'

import {
  motion,
  MotionConfig,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from 'framer-motion'
import { useEffect, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'

import { cn } from '@/lib/utils'

export const EASE = [0.22, 1, 0.36, 1] as const

/** Respecte `prefers-reduced-motion` pour toutes les animations de transformation de l'application. */
export function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>
}

type Tag = 'div' | 'ul' | 'ol' | 'li' | 'section' | 'article' | 'p' | 'span'

/** Apparition au défilement : une seule fois, légèrement avant d'entrer dans l'écran. */
export function Reveal({ children, delay = 0, y = 28, x = 0, scale = 1, className, tag = 'div', style }: { children: ReactNode; delay?: number; y?: number; x?: number; scale?: number; className?: string; tag?: Tag; style?: CSSProperties }) {
  const Comp = motion[tag] as typeof motion.div
  return (
    <Comp
      className={className}
      style={style}
      initial={{ opacity: 0, y, x, scale }}
      whileInView={{ opacity: 1, y: 0, x: 0, scale: 1 }}
      viewport={{ once: true, margin: '0px 0px -8% 0px' }}
      transition={{ duration: 0.7, delay, ease: EASE }}
    >
      {children}
    </Comp>
  )
}

const container = { hidden: {}, show: { transition: { staggerChildren: 0.09, delayChildren: 0.05 } } }
const item = { hidden: { opacity: 0, y: 26, scale: 0.98 }, show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.6, ease: EASE } } }

/** Conteneur dont les enfants `StaggerItem` apparaissent l'un après l'autre. */
export function Stagger({ children, className, tag = 'div', gap }: { children: ReactNode; className?: string; tag?: Tag; gap?: number }) {
  const Comp = motion[tag] as typeof motion.div
  const variants = gap === undefined ? container : { hidden: {}, show: { transition: { staggerChildren: gap, delayChildren: 0.05 } } }
  return (
    <Comp className={className} variants={variants} initial="hidden" whileInView="show" viewport={{ once: true, margin: '0px 0px -8% 0px' }}>
      {children}
    </Comp>
  )
}

export function StaggerItem({ children, className, tag = 'div' }: { children: ReactNode; className?: string; tag?: Tag }) {
  const Comp = motion[tag] as typeof motion.div
  return <Comp className={className} variants={item}>{children}</Comp>
}

/**
 * Carte à halo : un reflet suit le curseur, la carte se soulève au survol. Le halo passe par des variables CSS
 * (aucun rendu React à chaque mouvement de souris).
 */
export function Spotlight({ children, className, lift = 5 }: { children: ReactNode; className?: string; lift?: number }) {
  const move = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`)
    e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`)
  }
  return (
    <motion.div
      onPointerMove={move}
      whileHover={{ y: -lift }}
      transition={{ type: 'spring', stiffness: 320, damping: 24 }}
      className={cn('group/spot relative overflow-hidden rounded-xl border border-line bg-panel transition-[border-color,box-shadow] duration-300 hover:border-accent/50 hover:shadow-[0_18px_50px_-24px_color-mix(in_oklab,var(--accent)_55%,transparent)]', className)}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover/spot:opacity-100"
        style={{ background: 'radial-gradient(380px circle at var(--mx, 50%) var(--my, 50%), color-mix(in oklab, var(--accent) 14%, transparent), transparent 62%)' }}
      />
      <div className="relative h-full">{children}</div>
    </motion.div>
  )
}

/** Scène en perspective : la scène s'incline légèrement vers le pointeur, chaque `Depth` flotte à sa profondeur. */
export function DepthScene({ children, className }: { children: ReactNode; className?: string }) {
  const px = useMotionValue(0)
  const py = useMotionValue(0)
  const sx = useSpring(px, { stiffness: 110, damping: 18 })
  const sy = useSpring(py, { stiffness: 110, damping: 18 })
  const rotateY = useTransform(sx, [-0.5, 0.5], [-9, 9])
  const rotateX = useTransform(sy, [-0.5, 0.5], [7, -7])
  return (
    <div
      className={cn('[perspective:1400px]', className)}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        px.set((e.clientX - r.left) / r.width - 0.5)
        py.set((e.clientY - r.top) / r.height - 0.5)
      }}
      onPointerLeave={() => { px.set(0); py.set(0) }}
    >
      <motion.div style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }} className="relative h-full w-full">{children}</motion.div>
    </div>
  )
}

export function Depth({ z, children, className }: { z: number; children: ReactNode; className?: string }) {
  return <div className={className} style={{ transform: `translateZ(${z}px)` }}>{children}</div>
}

/** Flottement lent et continu (arrêté si l'utilisateur réduit les animations). */
export function Float({ children, className, amplitude = 10, duration = 6, delay = 0 }: { children: ReactNode; className?: string; amplitude?: number; duration?: number; delay?: number }) {
  return (
    <motion.div className={className} animate={{ y: [0, -amplitude, 0] }} transition={{ duration, delay, repeat: Infinity, ease: 'easeInOut' }}>
      {children}
    </motion.div>
  )
}

/** Fine barre de progression de lecture en haut de la page. */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll()
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 28, restDelta: 0.001 })
  return <motion.div aria-hidden style={{ scaleX }} className="fixed inset-x-0 top-0 z-[60] h-[2px] origin-left bg-accent" />
}

/** Décalage vertical lié au défilement (effet de profondeur sur les fonds). */
export function useParallax(distance: number): MotionValue<number> {
  const { scrollY } = useScroll()
  return useTransform(scrollY, [0, 900], [0, distance])
}

export function Parallax({ children, className, distance = 120 }: { children?: ReactNode; className?: string; distance?: number }) {
  const y = useParallax(distance)
  return <motion.div aria-hidden style={{ y }} className={className}>{children}</motion.div>
}

/** Nombre qui monte jusqu'à sa valeur quand il devient visible. */
export function CountUp({ to, className, format }: { to: number; className?: string; format?: (n: number) => string }) {
  const [value, setValue] = useState(0)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    if (!seen) return
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / 1100)
      setValue(Math.round(to * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [seen, to])
  return (
    <motion.span className={className} onViewportEnter={() => setSeen(true)} viewport={{ once: true }}>
      {format ? format(value) : value}
    </motion.span>
  )
}

/** Transition douce entre deux onglets : le contenu entre par un léger glissement. */
export function TabPane({ id, children, className }: { id: string; children: ReactNode; className?: string }) {
  return (
    <motion.div key={id} className={className} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: EASE }}>
      {children}
    </motion.div>
  )
}
