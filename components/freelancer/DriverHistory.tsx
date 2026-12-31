'use client'

import { TrackLink } from '@/components/ui/track-link'
import { translate } from '@/lib/i18n/global'
import { CopyCode } from '@/components/ui/copy-code'
import { useT } from '@/context/I18nContext'
import { DriverPaymentAction } from '@/components/payment/DriverPaymentAction'
import { useEffect, useMemo, useState } from 'react'
import { CalendarIcon, CheckCircle2, CreditCard, Loader2, MapPin, Package, Search, Star } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { FINISHED_STATUSES, STATUS_LABEL, DriverDelivery, loadDriverDeliveries } from '@/services/deliveryLifecycle'
import { getRatingsForPerson, RatingResponseDTO } from '@/services/deliveryService'
import { EmptyState } from '@/components/ui/layout'
import { ErrorState, NoResults, SkeletonCards } from '@/components/ui/states'
import { appLocale } from '@/lib/formatDate'

const addr = (a?: { street?: string; district?: string; city?: string }) =>
  a ? [a.street, a.district, a.city].filter(Boolean).join(', ') || '—' : '—'

/** Historique réel : livraisons terminées du livreur + notes reçues. */
export function DriverHistory({ freelancerId }: { freelancerId?: string }) {
  const tr = useT()
  const [items, setItems] = useState<DriverDelivery[]>([])
  const [ratings, setRatings] = useState<RatingResponseDTO[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [tick, setTick] = useState(0)
  const [term, setTerm] = useState('')
  const [period, setPeriod] = useState('all')

  useEffect(() => {
    if (!freelancerId) return
    let cancelled = false
    setLoading(true)
    setError(null)
    Promise.all([
      loadDriverDeliveries(freelancerId),
      getRatingsForPerson(freelancerId).catch(() => [] as RatingResponseDTO[]),
    ])
      .then(([all, rs]) => {
        if (cancelled) return
        setItems(all.filter((i) => FINISHED_STATUSES.includes(String(i.delivery.status))))
        setRatings(rs)
      })
      .catch((e) => { if (!cancelled) setError(e) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [freelancerId, tick])

  const ratingFor = (deliveryId: string) => ratings.find((r) => r.deliveryId === deliveryId)?.rating

  const filtered = useMemo(() => {
    const now = Date.now()
    const t = term.trim().toLowerCase()
    return items.filter(({ delivery, announcement }) => {
      const text = [delivery.id, delivery.trackingCode, delivery.title, announcement?.title, announcement?.recipientLastName, addr(announcement?.deliveryAddress)]
        .filter(Boolean).join(' ').toLowerCase()
      if (t && !text.includes(t)) return false
      const when = new Date(delivery.updatedAt || delivery.createdAt || 0).getTime()
      if (period === 'today') return new Date(when).toDateString() === new Date().toDateString()
      if (period === 'week') return when >= now - 7 * 86400000
      if (period === 'month') return when >= now - 30 * 86400000
      return true
    })
  }, [items, term, period])

  if (!freelancerId) return <p className="text-sm text-muted-foreground py-12 text-center">{tr('freelancer.driverdeliveries.votre_profil_livreur_n_est')}</p>
  if (error && items.length === 0) return <ErrorState error={error} onRetry={() => setTick((n) => n + 1)} retrying={loading} />
  if (loading) return <SkeletonCards count={3} />

  return (
    <div className="w-full space-y-6">
      <Card>
        <CardContent className="p-6 flex flex-col md:flex-row gap-4">
          <div className="flex-1">
            <Label htmlFor="hist-search" className="text-sm font-semibold text-foreground mb-2">{tr('freelancer.driverhistory.rechercher_une_livraison')}</Label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input id="hist-search" placeholder={tr('freelancer.driverhistory.suivi_titre_ou_adresse')} value={term} onChange={(e) => setTerm(e.target.value)} className="pl-10" />
            </div>
          </div>
          <div className="md:w-64">
            <Label className="text-sm font-semibold text-foreground mb-2">{tr('freelancer.driverhistory.periode')}</Label>
            <select value={period} onChange={(e) => setPeriod(e.target.value)} className="w-full px-3 py-2 border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-accent">
              <option value="all">{tr('freelancer.driverhistory.toutes_les_livraisons')}</option>
              <option value="month">{tr('freelancer.driverhistory.30_derniers_jours')}</option>
              <option value="week">{tr('freelancer.driverhistory.7_derniers_jours')}</option>
              <option value="today">{tr('billing.adminreportspanel.aujourd_hui')}</option>
            </select>
          </div>
        </CardContent>
      </Card>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-panel">
          <EmptyState icon={<Package size={20} />} title={tr('freelancer.driverhistory.aucune_livraison_terminee')}>{tr('freelancer.driverhistory.vos_livraisons_livrees_echouees_ou')}</EmptyState>
        </div>
      ) : filtered.length === 0 ? (
        <NoResults query={term || tr('freelancer.driverhistory.periode')} onClear={() => { setTerm(''); setPeriod('all') }} />
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground text-right">{tr('freelancer.driverhistory.livraison', { length: filtered.length })}</p>
          {filtered.map(({ delivery, announcement }) => {
            const rating = ratingFor(delivery.id)
            const done = delivery.status === 'DELIVERED'
            const date = delivery.updatedAt || delivery.createdAt
            return (
              <Card key={delivery.id} className="hover:shadow-lg transition-shadow">
                <CardContent className="p-4 sm:p-6 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="flex-1 space-y-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <h3 className="font-bold text-lg text-foreground">{announcement?.title || delivery.title}</h3>
                      <Badge variant="outline" className={done ? 'bg-green-100 text-green-700 border-green-300' : 'bg-red-100 text-red-700 border-red-300'}>
                        {done && <CheckCircle2 className="w-3 h-3 mr-1" />}{STATUS_LABEL[String(delivery.status)] ?? delivery.status}
                      </Badge>
                      {delivery.trackingCode && <span className="inline-flex flex-wrap items-center gap-2"><CopyCode value={delivery.trackingCode} what={translate('ui.copy.what_tracking')} size="sm" /><TrackLink code={delivery.trackingCode} /></span>}
                    </div>
                    {date && <div className="flex items-center gap-2 text-sm text-muted-foreground"><CalendarIcon className="w-3 h-3" />{new Date(date).toLocaleString(appLocale())}</div>}
                    <div className="space-y-1 text-sm text-foreground/90">
                      <div className="flex items-start gap-2"><div className="w-2 h-2 bg-green-500 rounded-full mt-1.5" /><span><span className="font-medium">{tr('freelancer.driverdeliveries.retrait')}</span> {addr(announcement?.pickupAddress)}</span></div>
                      <div className="flex items-start gap-2"><div className="w-2 h-2 bg-red-500 rounded-full mt-1.5" /><span><span className="font-medium">{tr('freelancer.driverdeliveries.livraison')}</span> {addr(announcement?.deliveryAddress)}</span></div>
                    </div>
                    <div className="flex flex-wrap gap-4 text-sm">
                      <div className="flex items-center gap-1 text-muted-foreground"><MapPin className="w-3 h-3" />{delivery.distanceKm != null ? `${delivery.distanceKm.toFixed(1)} km` : '—'}</div>
                      <div className="flex items-center gap-1 text-green-600 font-semibold"><CreditCard className="w-3 h-3" />{tr('expedition.paymentstepexpedition.fcfa', { toLocaleString: Math.round(delivery.tarif).toLocaleString(appLocale()) })}</div>
                    </div>
                    {done && <DriverPaymentAction deliveryId={delivery.id} status={String(delivery.status)} tarif={delivery.tarif} paymentMethod={announcement?.paymentMethod} />}
                  </div>
                  <div className="flex items-center gap-2 bg-yellow-50 dark:bg-yellow-950/30 px-4 py-3 rounded-lg shrink-0">
                    {rating != null ? (
                      <>
                        <div className="flex items-center gap-1">{[...Array(5)].map((_, i) => <Star key={i} className={cn('w-5 h-5', i < Math.round(rating) ? 'text-yellow-500 fill-current' : 'text-faint')} />)}</div>
                        <span className="text-2xl font-bold text-yellow-600 ml-1">{rating}</span>
                      </>
                    ) : <span className="text-sm text-muted-foreground">{tr('freelancer.driverhistory.pas_encore_notee')}</span>}
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
