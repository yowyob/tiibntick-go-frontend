'use client'

import { MapPinned, UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'

import { PlaceChangePanel } from '@/components/destination/PlaceChangePanel'
import { RecipientChangePanel } from '@/components/destination/RecipientChangePanel'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useT } from '@/context/I18nContext'
import { cachedNeedsOf, needForAnnouncement } from '@/services/deliveryNeedService'

/** Gérer le destinataire et le lieu de livraison d'un besoin Go : deux onglets, chacun avec son devis et son historique. */
export function NeedDestinationManager({
  needId, courierElected, open, onOpenChange, onChanged,
}: {
  needId: string
  /** Le livreur est élu : seul cas où le lieu peut changer (le Core répond 409 NO_COURIER_YET sinon). */
  courierElected: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  onChanged?: () => void
}) {
  const t = useT()
  const [tab, setTab] = useState<'recipient' | 'place'>('recipient')
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] max-w-2xl flex-col gap-4 overflow-y-auto" data-testid="need-destination-manager">
        <DialogHeader>
          <DialogTitle>{t('destination.manage.title')}</DialogTitle>
          <DialogDescription>{t('destination.manage.description')}</DialogDescription>
        </DialogHeader>
        <Tabs value={tab} onValueChange={(v) => setTab(v as 'recipient' | 'place')}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="recipient" data-testid="tab-recipient"><UserRound />{t('destination.tab.recipient')}</TabsTrigger>
            <TabsTrigger value="place" data-testid="tab-place"><MapPinned />{t('destination.tab.place')}</TabsTrigger>
          </TabsList>
          <TabsContent value="recipient" className="pt-3"><RecipientChangePanel needId={needId} onChanged={onChanged} /></TabsContent>
          <TabsContent value="place" className="pt-3"><PlaceChangePanel needId={needId} courierElected={courierElected} onChanged={onChanged} /></TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}

/**
 * Entrée « Destinataire et lieu » d'une annonce Go : retrouve le besoin de l'annonce et n'apparaît que s'il existe (une annonce
 * Freelancer n'a pas de besoin ; une lecture ratée laisse l'annonce sans le bouton, sans bruit).
 */
export function NeedDestinationButton({ announcementId, userId, courierElected, onChanged }: { announcementId: string; userId?: string; courierElected: boolean; onChanged?: () => void }) {
  const t = useT()
  const [needId, setNeedId] = useState<string | null>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    cachedNeedsOf(userId)
      .then((needs) => { if (!cancelled) setNeedId(needForAnnouncement(needs, announcementId)?.id ?? null) })
      .catch(() => { if (!cancelled) setNeedId(null) })
    return () => { cancelled = true }
  }, [userId, announcementId])

  if (!needId) return null
  return (
    <>
      <Button size="sm" variant="outline" className="flex-1" onClick={() => setOpen(true)} data-testid="need-destination-open">
        <MapPinned className="h-4 w-4" aria-hidden />{t('destination.manage.open')}
      </Button>
      {open && <NeedDestinationManager needId={needId} courierElected={courierElected} open onOpenChange={setOpen} onChanged={onChanged} />}
    </>
  )
}
