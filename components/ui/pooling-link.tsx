'use client'

import { Repeat2 } from 'lucide-react'
import { useT } from '@/context/I18nContext'
import { poolingUrl } from '@/lib/linkUrl'

/** Invite à ouvrir le covoiturage de colis de Link : les suggestions de transfert se voient et se traitent sur la carte. */
export function PoolingLink() {
  const t = useT()
  return (
    <a href={poolingUrl()} target="_blank" rel="noopener noreferrer"
      className="flex items-start gap-3 rounded-xl border border-line bg-panel p-3 text-left transition-colors hover:bg-sunken focus-visible:outline-2 focus-visible:outline-accent">
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg border border-line bg-sunken text-accent-strong"><Repeat2 size={16} aria-hidden /></span>
      <span className="min-w-0">
        <span className="block text-[14px] font-medium text-ink">{t('ui.pooling.title')}</span>
        <span className="block text-[12.5px] text-mute">{t('ui.pooling.text')}</span>
        <span className="sr-only">{t('ui.track.new_tab')}</span>
      </span>
    </a>
  )
}
