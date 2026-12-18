import * as React from 'react'

import { cn } from '@/lib/utils'

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'border-border placeholder:text-faint bg-card text-foreground flex field-sizing-content min-h-20 w-full rounded-lg border px-3 py-2 text-[14px] transition-[border-color,box-shadow] outline-none',
        'focus-visible:border-accent focus-visible:ring-accent/20 focus-visible:ring-[3px]',
        'aria-invalid:border-destructive aria-invalid:ring-destructive/20 disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60',
        className,
      )}
      {...props}
    />
  )
}

export { Textarea }
