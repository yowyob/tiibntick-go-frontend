'use client'

import { TrackLink } from '@/components/ui/track-link'
import { PoolingLink } from '@/components/ui/pooling-link'
import { translate } from '@/lib/i18n/global'
import { CopyCode } from '@/components/ui/copy-code'
import { useT } from '@/context/I18nContext'
import { useCallback, useEffect, useState } from 'react'
import { ParcelChatButton } from '@/components/parcel/ParcelChatButton'
import { blockKey, codeKindLabel, forgetBlock, formatCountdown, handoverProblemKey, readHandoverProblem, rememberBlock, remainingBlockSeconds } from '@/lib/parcelCodes'
import { AlertTriangle, CheckCircle2, CloudOff, Image as ImageIcon, Loader2, MapPin, Navigation, Package, Phone, RefreshCw, ShieldAlert, Truck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import {
  ACTIVE_STATUSES,
  DriverDelivery,
  DriverStep,
  STATUS_LABEL,
  coreErrorMessage,
  loadDriverDeliveries,
  driverSteps,
} from '@/services/deliveryLifecycle'
import { offlineFor } from '@/lib/offlineRuntime'
import { readThrough } from '@/lib/offlineSnapshots'
import { isTransportError } from '@/lib/offlineQueue'
import { proofSlotsFor } from '@/lib/imageProof'
import { ATTEMPT_FAILURE_REASONS, FINAL_ATTEMPT_REASONS } from '@/lib/deliveryStatus'
import type { ProofFile } from '@/services/offlineDeliveries'
import { ProofCapture } from '@/components/freelancer/ProofCapture'
import { OfflineBanner } from '@/components/freelancer/OfflineBanner'
import { useOfflineQueue } from '@/components/freelancer/useOfflineQueue'
import { DeliveryProofsGallery } from '@/components/freelancer/DeliveryProofsGallery'
import { DriverPaymentAction } from '@/components/payment/DriverPaymentAction'
import { CashRemitPanel } from '@/components/freelancer/CashRemitPanel'
import { CashClosurePanel } from '@/components/freelancer/CashClosurePanel'
import { InvitationsPanel } from '@/components/freelancer/InvitationsPanel'
import { onNewNotifications } from '@/lib/inboxEvents'
import { EmptyState } from '@/components/ui/layout'
import { ErrorState, SkeletonCards } from '@/components/ui/states'

const fmt = (n?: number | null) => (n == null ? '0' : Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' '))
const addr = (a?: { street?: string; district?: string; city?: string }) =>
  a ? [a.street, a.district, a.city].filter(Boolean).join(', ') || '—' : '—'

interface Props {
  /** Id du PROFIL livreur (pas l'actorId). */
  freelancerId?: string
  /** Id de l'utilisateur connecté (= acteur Core) : propriétaire de la file hors-ligne. */
  userId?: string
  onGoToAnnouncements: () => void
  /** Ouvre le support avec une livraison préremplie. */
  onSupport: (action: 'incident' | 'dispute', deliveryId: string) => void
  /** Appelé après chaque changement de statut réussi (rafraîchit compteurs/accueil). */
  onChanged?: () => void
}

/** Livraisons en cours du livreur, avec le cycle de vie complet piloté par le Core. */
export function DriverDeliveries({ freelancerId, userId, onGoToAnnouncements, onSupport, onChanged }: Props) {
  const tr = useT()
  const t = useT()
  const { toast } = useToast()
  const [items, setItems] = useState<DriverDelivery[]>([])
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState<unknown>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [codeDialog, setCodeDialog] = useState<{ item: DriverDelivery; step: DriverStep } | null>(null)
  const [code, setCode] = useState('')
  /** Refus du Core pour le code saisi (clé de traduction) : dit dans la fenêtre, la saisie reste, rien n'est rejoué. */
  const [codeProblem, setCodeProblem] = useState<string | null>(null)
  /** Secondes restantes d'un blocage après trop d'essais (0 = pas bloqué). */
  const [blockedLeft, setBlockedLeft] = useState(0)
  const [reason, setReason] = useState<string>(ATTEMPT_FAILURE_REASONS[0])
  const [proofs, setProofs] = useState<ProofFile[]>([])
  const [proofsOpen, setProofsOpen] = useState<string | null>(null)
  /** Étapes déjà faites sur le téléphone mais pas encore confirmées par le Core. */
  /** Date de la copie locale quand la liste affichée vient du téléphone faute de réseau. */
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const [optimistic, setOptimistic] = useState<Record<string, string>>({})

  const refresh = useCallback(async () => {
    if (!freelancerId) return
    setLoading(true)
    try {
      const { data: all, savedAt: copyDate } = await readThrough(
        userId, `driver-deliveries:${freelancerId}`, () => loadDriverDeliveries(freelancerId), isTransportError,
      )
      setItems(all.filter((i) => ACTIVE_STATUSES.includes(String(i.delivery.status))))
      setSavedAt(copyDate)
      setLoadError(null)
    } catch (e) {
      setLoadError(e)
    } finally {
      setLoading(false)
    }
  }, [freelancerId, userId, toast])

  useEffect(() => { refresh() }, [refresh])
  // Un événement du Core (changement d'état, annulation, incident…) arrive dans la boîte : on recharge la liste.
  useEffect(() => onNewNotifications(() => { void refresh() }), [refresh])

  const offline = useOfflineQueue(userId, {
    onNotify: (m) => toast(m),
    onSynced: () => { setOptimistic({}); void refresh(); onChanged?.() },
  })

  const apply = async (item: DriverDelivery, step: DriverStep, confirmationCode?: string, failureReason?: string) => {
    if (!userId) return
    setBusyId(item.delivery.id)
    try {
      const r = await offlineFor(userId).submit(item.delivery.id, step.to, { confirmationCode, relayPointId: step.relayPointId, reason: step.needsReason ? failureReason : undefined }, proofs)
      if (r.queued) {
        setOptimistic((o) => ({ ...o, [item.delivery.id]: step.to }))
        toast({
          title: tr('freelancer.driverdeliveries.enregistre_sur_le_telephone'),
          description: tr('freelancer.driverdeliveries.pas_de_reseau_l_etape'),
        })
      } else {
        toast({
          title: STATUS_LABEL[step.to] ?? step.to,
          description: r.proofsPending ? tr('freelancer.driverdeliveries.statut_mis_a_jour_preuve', { proofsPending: r.proofsPending }) : tr('freelancer.driverdeliveries.statut_mis_a_jour'),
        })
      }
      if (step.codeKind) forgetBlock(blockKey(item.delivery.id, step.codeKind))
      setCodeDialog(null)
      setCode('')
      setCodeProblem(null)
      setReason(ATTEMPT_FAILURE_REASONS[0])
      setProofs([])
      if (!r.queued) {
        await refresh()
        onChanged?.()
      }
      void offline.flushNow()
    } catch (e: any) {
      const problem = step.needsCode ? readHandoverProblem(e, { codeSent: !!confirmationCode }) : null
      if (problem) {
        // Un refus de code se lit dans la fenêtre de saisie, à côté du champ ; la saisie est conservée.
        setCodeProblem(handoverProblemKey(problem))
        if (problem.kind === 'BLOCKED' && step.codeKind) {
          rememberBlock(blockKey(item.delivery.id, step.codeKind), problem.retryAfterSeconds)
          setBlockedLeft(remainingBlockSeconds(blockKey(item.delivery.id, step.codeKind)))
        }
        return
      }
      const status = e?.response?.status
      const description =
        e?.name === 'ProofVaultDeclinedError' ? e.message :
        status === 403 ? tr('freelancer.driverdeliveries.cette_livraison_ne_vous_est') :
        status === 400 && !e?.response?.data ? tr('freelancer.driverdeliveries.le_core_a_refuse_ce') :
        coreErrorMessage(e)
      toast({ title: tr('freelancer.driverdeliveries.changement_refuse'), description, variant: 'destructive' })
    } finally {
      setBusyId(null)
    }
  }

  const onStep = (item: DriverDelivery, step: DriverStep) => {
    if (step.needsCode || step.needsReason || proofSlotsFor(step.to).length > 0) {
      setCode(''); setCodeProblem(null); setReason(ATTEMPT_FAILURE_REASONS[0]); setProofs([])
      const left = step.codeKind ? remainingBlockSeconds(blockKey(item.delivery.id, step.codeKind)) : 0
      setBlockedLeft(left)
      if (left > 0) setCodeProblem('parcel.handover.err_blocked') // un blocage encore actif se retrouve à la réouverture
      setCodeDialog({ item, step })
    }
    else apply(item, step)
  }

  // Compte à rebours d'un blocage : une seconde à la fois, jusqu'à la levée.
  useEffect(() => {
    if (blockedLeft <= 0 || !codeDialog?.step.codeKind) return
    const key = blockKey(codeDialog.item.delivery.id, codeDialog.step.codeKind)
    const timer = setInterval(() => {
      const left = remainingBlockSeconds(key)
      setBlockedLeft(left)
      if (left === 0) setCodeProblem(null)
    }, 1000)
    return () => clearInterval(timer)
  }, [blockedLeft > 0, codeDialog])

  if (!freelancerId) {
    return <p className="text-sm text-muted-foreground py-12 text-center">{t('freelancer.driverdeliveries.votre_profil_livreur_n_est')}</p>
  }

  if (loadError && items.length === 0) return <ErrorState error={loadError} onRetry={refresh} retrying={loading} />
  if (loading && items.length === 0) return <SkeletonCards count={3} />

  return (
    <div className="space-y-4">
      <OfflineBanner state={offline} />
      {savedAt !== null && (
        <p role="status" data-testid="stale-copy" className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {t('freelancer.driverdeliveries.copie_locale', { date: new Date(savedAt).toLocaleString() })}
        </p>
      )}
      <InvitationsPanel onAccepted={onChanged} />
      <CashRemitPanel onChanged={onChanged} />
      <CashClosurePanel onChanged={onChanged} />
      <PoolingLink />
      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={refresh} disabled={loading}>
          <RefreshCw className={cn('w-4 h-4 mr-2', loading && 'animate-spin')} /> {t('admin.actualiser')}
        </Button>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-panel">
          <EmptyState
            icon={<Truck size={20} />}
            title={t('freelancer.driverdeliveries.aucune_livraison_en_cours')}
            action={<Button onClick={onGoToAnnouncements}>{t('freelancer.driverdeliveries.voir_les_annonces')}</Button>}
          >
            {t('freelancer.driverdeliveries.une_livraison_apparait_ici_des')}
          </EmptyState>
        </div>
      ) : (
        <div className="grid gap-4">
          {items.map((item) => {
            const { delivery, announcement } = item
            const shownStatus = optimistic[delivery.id] ?? String(delivery.status)
            const queuedLocally = optimistic[delivery.id] !== undefined
            const steps = driverSteps(shownStatus, { destinationRelayPointId: announcement?.destinationRelayPointId })
            const busy = busyId === delivery.id
            return (
              <Card key={delivery.id} className="bg-card border border-border shadow-md rounded-xl">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <CardTitle className="text-base">{announcement?.title || delivery.title}</CardTitle>
                      <p className="text-[10px] text-muted-foreground italic">
                        {announcement?.pickupAddress?.city || '—'} → {announcement?.deliveryAddress?.city || '—'}
                      </p>
                      {delivery.trackingCode && <div className="mt-1 flex flex-wrap items-center gap-2"><CopyCode value={delivery.trackingCode} what={translate('ui.copy.what_tracking')} size="sm" /><TrackLink code={delivery.trackingCode} /></div>}
                    </div>
                    <Badge variant="outline" className="bg-accent-soft text-accent-strong border-accent/40 shrink-0">
                      {queuedLocally ? <CloudOff className="w-3 h-3 mr-1" /> : <Package className="w-3 h-3 mr-1" />}{STATUS_LABEL[shownStatus] ?? shownStatus}{queuedLocally && ` · ${t('admin.en_attente')}`}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-accent-strong mt-0.5 shrink-0" />
                    <div className="space-y-1 flex-1 text-sm text-foreground/90">
                      <div className="flex items-center gap-2"><div className="w-2 h-2 bg-green-500 rounded-full" /><span><span className="font-medium">{t('freelancer.driverdeliveries.retrait')}</span> {addr(announcement?.pickupAddress)}</span></div>
                      <div className="flex items-center gap-2"><div className="w-2 h-2 bg-red-500 rounded-full" /><span><span className="font-medium">{t('freelancer.driverdeliveries.livraison')}</span> {addr(announcement?.deliveryAddress)}</span></div>
                    </div>
                  </div>
                  {(announcement?.recipientFirstName || announcement?.recipientPhone) && (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Phone className="w-4 h-4" />
                      <span>{t('freelancer.driverdeliveries.destinataire')} {[announcement?.recipientFirstName, announcement?.recipientLastName].filter(Boolean).join(' ')} {announcement?.recipientPhone}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-sm text-muted-foreground pt-2 border-t">
                    <div className="flex items-center gap-2"><Navigation className="w-4 h-4" /><span>{delivery.distanceKm != null ? `${delivery.distanceKm.toFixed(1)} km` : announcement?.distance != null ? `${announcement.distance.toFixed(1)} km` : '—'}</span></div>
                    <span className="font-semibold text-green-600">{t('freelancer.fcfa', { value: fmt(delivery.tarif) })}</span>
                  </div>
                  <DriverPaymentAction deliveryId={delivery.id} status={shownStatus} tarif={delivery.tarif} paymentMethod={announcement?.paymentMethod} />
                  <div className="flex flex-wrap gap-2 pt-1">
                    {steps.map((step) => (
                      <Button key={`${step.to}-${step.label}`} size="sm" disabled={busy}
                        variant={step.secondary ? 'outline' : 'default'}
                        className={step.secondary ? undefined : 'flex-1 bg-primary text-white'}
                        onClick={() => onStep(item, step)}>
                        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <><CheckCircle2 className="w-4 h-4 mr-2" />{step.label}</>}
                      </Button>
                    ))}
                    <ParcelChatButton parcelId={delivery.id} />
                    <Button size="sm" variant="outline" onClick={() => setProofsOpen(proofsOpen === delivery.id ? null : delivery.id)}><ImageIcon className="w-4 h-4 mr-2" />{t('app.preuves')}</Button>
                    <Button size="sm" variant="outline" onClick={() => onSupport('incident', delivery.id)}><AlertTriangle className="w-4 h-4 mr-2" />{t('app.incident_2')}</Button>
                    <Button size="sm" variant="outline" onClick={() => onSupport('dispute', delivery.id)}><ShieldAlert className="w-4 h-4 mr-2" />{t('freelancer.driverdeliveries.litige')}</Button>
                  </div>
                  {proofsOpen === delivery.id && <DeliveryProofsGallery deliveryId={delivery.id} className="pt-2 border-t" />}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      <Dialog open={!!codeDialog} onOpenChange={(o) => { if (!o) { setCodeDialog(null); setCode(''); setCodeProblem(null); setProofs([]) } }}>
        <DialogContent className="max-w-sm max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{codeDialog?.step.needsReason ? tr('services.deliverylifecycle.attempt_dialog_title') : codeDialog?.step.needsCode ? (codeDialog.step.codeKind ? codeKindLabel(codeDialog.step.codeKind) : tr('wallet.confirmcodestep.code_de_confirmation')) : codeDialog?.step.label}</DialogTitle>
            <DialogDescription>
              {codeDialog?.step.needsReason
                ? tr('services.deliverylifecycle.attempt_dialog_description')
                : codeDialog?.step.needsCode
                ? `${codeDialog.step.codeKind ? tr(`parcel.handover.ask_${codeDialog.step.codeKind.toLowerCase()}`) : tr('freelancer.driverdeliveries.ask_code', { from: codeDialog.step.codeFrom })}${!offline.online ? ` ${tr('freelancer.driverdeliveries.ask_code_offline')}` : ''}`
                : tr('freelancer.driverdeliveries.ajoutez_des_preuves_si_vous')}
            </DialogDescription>
          </DialogHeader>
          {codeDialog?.step.needsCode && (
            <div className="space-y-2 py-2">
              <Label htmlFor="confirm-code">{codeDialog.step.codeKind ? codeKindLabel(codeDialog.step.codeKind) : t('freelancer.driverdeliveries.code')}</Label>
              <Input id="confirm-code" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={6} placeholder="••••••" value={code}
                aria-invalid={!!codeProblem} aria-describedby={codeProblem ? 'confirm-code-problem' : undefined}
                disabled={blockedLeft > 0}
                onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); if (codeProblem && blockedLeft === 0) setCodeProblem(null) }} className="text-center tracking-[0.5em] text-lg" />
              {codeProblem && (
                <div id="confirm-code-problem" className="space-y-1 rounded-lg border border-bad/25 bg-bad/5 px-3 py-2 text-[13px] text-ink">
                  {/* Seul le refus est annoncé ; le décompte change chaque seconde et ne doit pas être relu à chaque fois. */}
                  <p role="alert">{t(codeProblem)}</p>
                  {blockedLeft > 0 && <p role="timer" aria-live="off" className="font-mono tnum" data-testid="block-countdown">{t('parcel.handover.retry_in', { time: formatCountdown(blockedLeft) })}</p>}
                </div>
              )}
            </div>
          )}
          {codeDialog?.step.needsReason && (
            <div className="space-y-2 py-2">
              <Label htmlFor="attempt-reason">{t('freelancer.driverdeliveries.motif')}</Label>
              <select id="attempt-reason" value={reason} onChange={(e) => setReason(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                {ATTEMPT_FAILURE_REASONS.map((r) => (
                  <option key={r} value={r}>{tr(`services.deliverylifecycle.reason_${r}`)}</option>
                ))}
              </select>
              {FINAL_ATTEMPT_REASONS.includes(reason) && (
                <p className="text-xs text-amber-700">{tr('services.deliverylifecycle.attempt_final_warning')}</p>
              )}
            </div>
          )}
          {codeDialog && <ProofCapture status={codeDialog.step.to} value={proofs} onChange={setProofs} />}
          <DialogFooter>
            <Button variant="outline" onClick={() => { setCodeDialog(null); setCode(''); setCodeProblem(null); setProofs([]) }}>{t('admin.annuler')}</Button>
            <Button className="bg-primary hover:bg-primary/90 text-white" disabled={(!!codeDialog?.step.needsCode && code.length !== 6) || !!busyId || blockedLeft > 0}
              onClick={() => codeDialog && apply(codeDialog.item, codeDialog.step, code, reason)}>
              {busyId ? <Loader2 className="w-4 h-4 animate-spin" /> : tr('expedition.signaturestep.valider')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
