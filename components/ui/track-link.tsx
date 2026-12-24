'use client'

import { MapPinned } from 'lucide-react'

import { useT } from '@/context/I18nContext'
import { trackOnMapUrl } from '@/lib/linkUrl'
import { cn } from '@/lib/utils'

/** « Suivre sur la carte » : ouvre Link (la carte du réseau) sur ce colis, dans un nouvel onglet. */
export function TrackLink({ code, className }: { code: string; className?: string }) {
  const tr = useT()
  return (
    <a
      href={trackOnMapUrl(code)}
      target="_blank"
      rel="noopener noreferrer"
      className={cn('inline-flex items-center gap-1.5 rounded-md border border-line px-2 py-1 text-[12.5px] font-medium text-ink transition-colors hover:bg-sunken focus-visible:outline-2 focus-visible:outline-accent', className)}
    >
      <MapPinned size={13} aria-hidden />
      {tr('ui.track.on_map')}
      <span className="sr-only"> ({tr('ui.track.new_tab')})</span>
    </a>
  )
}
