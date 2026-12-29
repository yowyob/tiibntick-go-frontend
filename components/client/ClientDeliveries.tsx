'use client'

import { TrackLink } from '@/components/ui/track-link'
import { CopyCode } from '@/components/ui/copy-code'
import { useT } from '@/context/I18nContext'
import { useCallback, useEffect, useState } from 'react'
import { onNewNotifications } from '@/lib/inboxEvents'
import Link from 'next/link'
import { CheckCircle2, CreditCard, Loader2, MapPin, Navigation, Package, RefreshCw, Star, Truck } from 'lucide-react'
import { EmptyState } from '@/components/ui/layout'
import { ErrorState, SkeletonCards } from '@/components/ui/states'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import { AnnouncementResponseDTO, getAnnouncementByClientId } from '@/services/announcementService'
import { ACTIVE_STATUSES, CoreDelivery, STATUS_LABEL, coreErrorMessage, normalizeCoreDelivery } from '@/services/deliveryLifecycle'
import { getDeliveryByAnnouncementId } from '@/services/deliveryService'
import { PaymentChallenge, PaymentStatus, confirmPayment, getPaymentStatus, paymentView, startPayment } from '@/services/deliveryPaymentService'
import { getMyWallet } from '@/services/walletService'
import { ConfirmCodeStep } from '@/components/wallet/ConfirmCodeStep'
import { ParcelChatButton } from '@/components/parcel/ParcelChatButton'

const fmt = (n?: number | null) => (n == null ? '0' : Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' '))

interface Row { announcement: AnnouncementResponseDTO; delivery?: CoreDelivery; payment?: PaymentStatus | null }

interface Props {
  clientId?: string
  /// 'active' = livraisons en cours, 'done' = terminées (historique)
  mode: 'active' | 'done'
  onPublish?: () => void
  /** Ouvre l'onglet Portefeuille (recharger avant de payer). */
  onOpenWallet?: () => void
}

/** Livraisons du client : suivi, paiement (wallet Kernel), notation. */
export function ClientDeliveries({ clientId, mode, onPublish, onOpenWallet }: Props) {
  const tr = useT()
  const t = useT()
  const { toast } = useToast()
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState<unknown>(null)
  const [payRow, setPayRow] = useState<Row | null>(null)
  const [challenge, setChallenge] = useState<PaymentChallenge | null>(null)
  const [balance, setBalance] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    if (!clientId) return
    setLoading(true)
    try {
      const anns = (await getAnnouncementByClientId(clientId)).filter((a) => a.deliveryId || a.assignedDeliveryPersonId)
      const built = await Promise.all(anns.map(async (announcement): Promise<Row> => {
        try {
          const delivery = normalizeCoreDelivery(await getDeliveryByAnnouncementId(announcement.id))
          // Le paiement s'ouvre pendant la course (dès que le livreur a son code), pas seulement à la livraison.
          const payment = delivery.status === 'CANCELLED' ? undefined : await getPaymentStatus(delivery.id).catch(() => null)
          return { announcement, delivery, payment }
        } catch {
          return { announcement }
        }
      }))
      setRows(built.filter((r) => {
        const st = String(r.delivery?.status ?? '')
        const finished = !!st && !ACTIVE_STATUSES.includes(st)
        return mode === 'done' ? finished : !finished
      }))
      setLoadError(null)
    } catch (e) {
      setLoadError(e)
    } finally {
      setLoading(false)
    }
  }, [clientId, mode, toast])

  useEffect(() => { refresh() }, [refresh])
  // Un événement du Core (livreur en route, colis remis…) arrive dans la boîte : on recharge la liste.
  useEffect(() => onNewNotifications(() => { void refresh() }), [refresh])

  const closePay = () => { setPayRow(null); setChallenge(null) }

  const openPay = async (row: Row) => {
    if (!row.delivery) return
    setPayRow(row); setChallenge(null); setBalance(null); setBusy(true)
    try {
      getMyWallet().then((w) => setBalance(w ? w.balance : 0)).catch(() => setBalance(null))
      setChallenge(await startPayment(row.delivery.id))
    } catch (e: any) {
      const s = e?.response?.status
      toast({
        title: tr('client.clientdeliveries.paiement_impossible'),
        description: s === 409 ? tr('client.clientdeliveries.le_livreur_n_a_pas') : coreErrorMessage(e),
        variant: 'destructive',
      })
      closePay()
    } finally { setBusy(false) }
  }

  const submitPay = async (code: string) => {
    if (!payRow?.delivery || !challenge) return
    setBusy(true)
    try {
      await confirmPayment(payRow.delivery.id, challenge.challengeToken, code)
      toast({ title: tr('client.clientdeliveries.paiement_effectue'), description: tr('client.clientdeliveries.transferes_au_livreur', { value: fmt(challenge.amount), currency: challenge.currency }) })
      closePay()
      refresh()
    } catch (e) {
      toast({ title: tr('client.clientdeliveries.paiement_refuse'), description: coreErrorMessage(e), variant: 'destructive' })
    } finally { setBusy(false) }
  }

  if (!clientId) return <p className="text-sm text-muted-foreground py-12 text-center">{t('client.clientdeliveries.votre_profil_client_n_est')}</p>
  if (loadError && rows.length === 0) return <ErrorState error={loadError} onRetry={refresh} retrying={loading} />
  if (loading && rows.length === 0) return <SkeletonCards count={3} />

  return (
    <div className="space-y-4">
      <div className="flex justify-end gap-2">
        {onPublish && mode === 'active' && <Button className="bg-primary text-white" size="sm" onClick={onPublish}>{t('user.publier_une_annonce')}</Button>}
        <Button variant="outline" size="sm" onClick={refresh} disabled={loading}><RefreshCw className={cn('w-4 h-4 mr-2', loading && 'animate-spin')} />{t('admin.actualiser')}</Button>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-panel">
          <EmptyState icon={<Package size={20} />} title={mode === 'active' ? tr('freelancer.driverdeliveries.aucune_livraison_en_cours') : tr('client.clientdeliveries.aucun_historique')}>
            {mode === 'active' ? tr('client.clientdeliveries.une_livraison_demarre_des_que') : tr('client.clientdeliveries.vos_livraisons_terminees_apparaitront_ici')}
          </EmptyState>
        </div>
      ) : (
        <div className="grid gap-4">
          {rows.map((row) => {
            const { announcement: a, delivery: d, payment } = row
            const st = String(d?.status ?? 'CREATED')
            const delivered = st === 'DELIVERED'
            const view = paymentView({ deliveryStatus: st, tarif: d?.tarif ?? a.finalAmount ?? a.amount, announcementPaymentMethod: a.paymentMethod, payment })
            return (
              <Card key={a.id} className="border border-border shadow-sm rounded-xl">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <CardTitle className="text-base truncate">{a.title}</CardTitle>
                      <p className="text-[10px] text-muted-foreground italic">{a.pickupAddress?.city || '—'} → {a.deliveryAddress?.city || '—'}</p>
                      {a.trackingCode && <div className="mt-1 flex flex-wrap items-center gap-2"><CopyCode value={a.trackingCode} what={t('ui.copy.what_tracking')} size="sm" /><TrackLink code={a.trackingCode} /></div>}
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <Badge variant="outline" className={delivered ? 'bg-green-100 text-green-700 border-green-300' : 'bg-accent-soft text-accent-strong border-accent/40'}>
                        {delivered ? <CheckCircle2 className="w-3 h-3 mr-1" /> : <Truck className="w-3 h-3 mr-1" />}{STATUS_LABEL[st] ?? st}
                      </Badge>
                      {d && <Badge variant="outline" className="text-[10px]">{view.label}</Badge>}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                    <span className="flex items-center gap-1"><MapPin className="w-4 h-4" />{[a.deliveryAddress?.street, a.deliveryAddress?.city].filter(Boolean).join(', ') || '—'}</span>
                    {a.distance != null && <span className="flex items-center gap-1"><Navigation className="w-4 h-4" />{t('expedition.routeexpedition.km', { toFixed: a.distance.toFixed(1) })}</span>}
                    <span className="font-semibold text-green-600">{t('freelancer.fcfa', { value: fmt(d?.tarif ?? a.finalAmount ?? a.amount) })}</span>
                  </div>
                  {(a.assignedDeliveryPersonFirstName || d?.freelancerName) && (
                    <p className="text-sm text-foreground/90">{t('client.clientdeliveries.livreur')} <span className="font-medium">{d?.freelancerName || `${a.assignedDeliveryPersonFirstName} ${a.assignedDeliveryPersonLastName ?? ''}`}</span>{(d?.freelancerPhone || a.assignedDeliveryPersonPhone) ? ` · ${d?.freelancerPhone || a.assignedDeliveryPersonPhone}` : ''}</p>
                  )}
                  {d && view.hint && !['PAID', 'CASH_COLLECTED', 'NOT_PAYABLE'].includes(view.kind) && (
                    <p className="text-xs rounded-md bg-muted px-3 py-2 text-muted-foreground"><span className="font-medium text-foreground/90">{view.label} · </span>{view.hint}</p>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button asChild size="sm" variant="outline"><Link href={`/delivery/${a.id}/tracking`}><Navigation className="w-4 h-4 mr-2" />{t('client.clientdeliveries.suivre')}</Link></Button>
                    {view.canPay && <Button size="sm" className="bg-primary hover:bg-primary/90 text-white" onClick={() => openPay(row)}><CreditCard className="w-4 h-4 mr-2" />{t('client.clientdeliveries.payer_fcfa', { value: fmt(d?.tarif ?? a.finalAmount ?? a.amount) })}</Button>}
                    {d && !delivered && <ParcelChatButton parcelId={d.id} />}
                    {delivered && <Button asChild size="sm" variant="outline"><Link href={`/delivery/${a.id}/rating?role=client`}><Star className="w-4 h-4 mr-2" />{t('client.clientdeliveries.noter_le_livreur')}</Link></Button>}
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      <Dialog open={!!payRow} onOpenChange={(o) => { if (!o) closePay() }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('client.clientdeliveries.payer_la_livraison')}</DialogTitle>
            <DialogDescription>
              {challenge ? tr('client.clientdeliveries.seront_preleves_de_votre_portefeuille', { value: fmt(challenge.amount), currency: challenge.currency }) : tr('client.clientdeliveries.preparation_du_paiement')}
            </DialogDescription>
          </DialogHeader>
          {challenge && balance !== null && balance < challenge.amount && (
            <div className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <p>{t('client.clientdeliveries.solde_insuffisant_fcfa_disponibles_pour', { value: fmt(balance), value2: fmt(challenge.amount) })}</p>
              {onOpenWallet && <Button size="sm" variant="outline" onClick={() => { closePay(); onOpenWallet() }}>{t('client.clientdeliveries.recharger_mon_portefeuille')}</Button>}
            </div>
          )}
          {challenge ? (
            <ConfirmCodeStep
              challenge={challenge}
              busy={busy}
              summary={tr('client.clientdeliveries.paiement_de_pour_cette_livraison', { value: fmt(challenge.amount), currency: challenge.currency })}
              onConfirm={submitPay}
              onCancel={closePay}
            />
          ) : <div className="flex justify-center py-6"><Loader2 className="w-6 h-6 animate-spin text-accent-strong" /></div>}
        </DialogContent>
      </Dialog>
    </div>
  )
}
