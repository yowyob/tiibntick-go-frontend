import { cn } from '@/lib/utils'

/** Marque : un « tick » dans un carré arrondi + le nom. Une seule couleur d'accent (même dessin que la console Entry). */
export function BrandMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden>
      <rect x="1" y="1" width="30" height="30" rx="9" fill="var(--ink)" />
      <path d="M9.5 16.8 14 21.2 22.6 11.4" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function Brand({ className, tag = 'Go' }: { className?: string; tag?: string }) {
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      <BrandMark />
      <span className="leading-none">
        <span className="block text-[15px] font-semibold tracking-[-0.01em] text-ink">
          TiiBn<span className="text-accent-strong">Tick</span>
        </span>
        {tag && <span className="mt-1 block text-[10.5px] font-medium uppercase tracking-[0.16em] text-faint">{tag}</span>}
      </span>
    </span>
  )
}
