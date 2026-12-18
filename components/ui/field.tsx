'use client'

import { useId, type ReactElement, type ReactNode, cloneElement } from 'react'

import { cn } from '@/lib/utils'

/**
 * Champ de formulaire : libellé visible, aide dessous, erreur À LA PLACE de l'aide (`role="alert"`, `aria-invalid`).
 * L'enfant reçoit l'`id` et les attributs d'accessibilité : pas besoin de les câbler à la main.
 */
export function Field({
  label, hint, error, required, className, children,
}: {
  label: ReactNode
  hint?: ReactNode
  error?: ReactNode
  required?: boolean
  className?: string
  children: ReactElement<{ id?: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }>
}) {
  const id = useId()
  const noteId = `${id}-note`
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="block text-[13px] font-medium text-ink">
        {label}
        {required && <span className="ml-0.5 text-bad" aria-hidden>*</span>}
      </label>
      {cloneElement(children, { id, 'aria-invalid': error ? true : undefined, 'aria-describedby': error || hint ? noteId : undefined })}
      {error ? (
        <p id={noteId} role="alert" className="text-[12.5px] text-bad">{error}</p>
      ) : hint ? (
        <p id={noteId} className="text-[12.5px] text-mute">{hint}</p>
      ) : null}
    </div>
  )
}

/** Liste déroulante native, au même gabarit que `Input` (clavier et mobile gratuits). */
export function NativeSelect({ className, children, ...props }: React.ComponentProps<'select'>) {
  return (
    <select
      className={cn(
        'h-9 w-full rounded-lg border border-border bg-card px-3 text-[14px] text-foreground outline-none transition-[border-color,box-shadow]',
        'focus-visible:border-accent focus-visible:ring-[3px] focus-visible:ring-accent/20 disabled:opacity-60 aria-invalid:border-destructive',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  )
}

/** Case à cocher avec sa phrase : toute la ligne est cliquable. */
export function CheckRow({ checked, onChange, children, hint }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 transition-colors', checked ? 'border-accent/60 bg-accent-soft/60' : 'border-line bg-panel hover:bg-sunken')}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[var(--accent-strong)]" />
      <span className="min-w-0 text-[13.5px] text-ink">
        {children}
        {hint && <span className="mt-0.5 block text-[12.5px] text-mute">{hint}</span>}
      </span>
    </label>
  )
}
