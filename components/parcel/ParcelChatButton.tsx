'use client'

import { MessageSquare } from 'lucide-react'
import { useEffect, useState } from 'react'

import { ParcelChatDialog } from '@/components/parcel/ParcelChatDialog'
import { readParties } from '@/components/parcel/useParcelParties'
import { Button } from '@/components/ui/button'
import { useT } from '@/context/I18nContext'
import { isParcelChatUnavailable } from '@/lib/parcelCodes'

/**
 * Entrée vers la messagerie du colis (id de la livraison, du besoin ou du colis). Elle n'apparaît pas quand le Core dit que la
 * messagerie n'existe pas pour ce colis (livraison sans besoin, colis inconnu, personne non concernée) ; une panne passagère
 * laisse l'entrée visible, la fenêtre propose « Réessayer ».
 */
export function ParcelChatButton({ parcelId, className }: { parcelId?: string; className?: string }) {
  const t = useT()
  const [available, setAvailable] = useState<boolean | null>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!parcelId) return
    let cancelled = false
    readParties(parcelId)
      .then(() => { if (!cancelled) setAvailable(true) })
      .catch((e) => { if (!cancelled) setAvailable(!isParcelChatUnavailable(e)) })
    return () => { cancelled = true }
  }, [parcelId])

  if (!parcelId || available === false) return null
  return (
    <>
      <Button size="sm" variant="outline" className={className} onClick={() => setOpen(true)} disabled={available === null} data-testid="parcel-chat-button">
        <MessageSquare className="mr-2 h-4 w-4" />{t('parcel.chat.open')}
      </Button>
      <ParcelChatDialog parcelId={parcelId} open={open} onOpenChange={setOpen} />
    </>
  )
}
