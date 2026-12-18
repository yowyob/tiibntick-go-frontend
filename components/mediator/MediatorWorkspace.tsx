'use client'

import { useT } from '@/context/I18nContext'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Loader2, Gavel, AlertTriangle, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import {
  availableActions,
  buildQueues,
  CLOSURE_OPTIONS,
  disputeStatusLabel,
  incidentManageActions,
  RESOLUTION_OPTIONS,
  validateRuling,
  visibleComments,
  type MediationAction,
} from '@/lib/mediation'
import { disputeCauseLabel, getDisputeById, type DisputeDetail, type DisputeSummary } from '@/services/disputeService'
import {
  assignMediator,
  closeDispute,
  confirmCompensation,
  escalateDispute,
  listTenantDisputes,
  postMediatorComment,
  ruleDispute,
  startMediation,
  verifyEvidence,
} from '@/services/mediationService'
import {
  closeIncident,
  incidentTypeLabel,
  listMyIncidents,
  resolveIncident,
  type IncidentResponse,
} from '@/services/incidentService'
import { getEvidenceSignedUrl } from '@/services/mediaEvidenceService'

interface Props {
  actorId: string
  tenantId: string
}

function apiErrorMessage(err: unknown, fallback: string) {
  const e = err as { response?: { data?: { message?: string; error?: string } }; message?: string }
  return e?.response?.data?.message || e?.response?.data?.error || e?.message || fallback
}

const PRIORITY_CLASS: Record<string, string> = {
  CRITICAL: 'bg-red-100 text-red-800 border-red-200',
  HIGH: 'bg-orange-100 text-orange-800 border-orange-200',
  NORMAL: 'bg-muted text-foreground border-border',
  LOW: 'bg-muted text-muted-foreground border-border',
}

export function MediatorWorkspace({ actorId, tenantId }: Props) {
  const tr = useT()
  const t = useT()
  const { toast } = useToast()
  const [disputes, setDisputes] = useState<DisputeSummary[]>([])
  const [incidents, setIncidents] = useState<IncidentResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<DisputeDetail | null>(null)
  const [busy, setBusy] = useState(false)

  const [message, setMessage] = useState('')
  const [internalNote, setInternalNote] = useState(false)
  const [resolutionType, setResolutionType] = useState('')
  const [summary, setSummary] = useState('')
  const [amount, setAmount] = useState('')
  const [beneficiaryId, setBeneficiaryId] = useState('')
  const [reason, setReason] = useState('')
  const [closureType, setClosureType] = useState('RESOLVED_WITHOUT_COMPENSATION')
  const [paymentReference, setPaymentReference] = useState('')

  const queues = useMemo(() => buildQueues(disputes, actorId), [disputes, actorId])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [page, inc] = await Promise.all([
        listTenantDisputes({ size: 100 }),
        listMyIncidents({ tenantId }).catch(() => [] as IncidentResponse[]),
      ])
      setDisputes(page.content ?? [])
      setIncidents(inc)
    } catch (err) {
      toast({ title: tr('mediator.mediatorworkspace.chargement_impossible'), description: apiErrorMessage(err, tr('mediator.mediatorworkspace.reessayez')), variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }, [tenantId, toast])

  useEffect(() => {
    void load()
  }, [load])

  const open = async (id: string) => {
    setBusy(true)
    try {
      setSelected(await getDisputeById(id))
    } catch (err) {
      toast({ title: tr('mediator.mediatorworkspace.litige_introuvable'), description: apiErrorMessage(err, tr('mediator.mediatorworkspace.acces_refuse')), variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  const act = async (label: string, run: () => Promise<DisputeDetail>) => {
    setBusy(true)
    try {
      const updated = await run()
      setSelected(updated)
      toast({ title: label })
      void load()
    } catch (err) {
      // 409 = transition refusée par le Core (état déjà changé par un collègue, etc.)
      toast({ title: tr('billing.admindslpanel.action_refusee'), description: apiErrorMessage(err, tr('mediator.mediatorworkspace.le_litige_a_change')), variant: 'destructive' })
      if (selected) void open(selected.id)
    } finally {
      setBusy(false)
    }
  }

  const actions: MediationAction[] = selected
    ? availableActions({ status: selected.status, assignedMediatorId: selected.assignedMediatorId, actorId })
    : []
  const can = (a: MediationAction) => actions.includes(a)

  const submitRuling = () => {
    if (!selected) return
    const problem = validateRuling({ resolutionType, summary, amount, beneficiaryId })
    if (problem) {
      toast({ title: tr('mediator.mediatorworkspace.decision_incomplete'), description: problem, variant: 'destructive' })
      return
    }
    const compensation = RESOLUTION_OPTIONS.find((o) => o.value === resolutionType)?.compensation === true
    void act(tr('mediator.mediatorworkspace.decision_rendue'), () =>
      ruleDispute(selected.id, {
        resolutionType,
        summary: summary.trim(),
        mediatorId: actorId,
        compensationRequired: compensation,
        ...(compensation
          ? {
              compensationAmount: Number(amount.replace(',', '.')),
              compensationCurrency: 'XAF',
              compensationMethod: 'WALLET_CREDIT',
              beneficiaryId: beneficiaryId.trim(),
            }
          : {}),
      }),
    )
  }

  const openEvidence = async (fileKey: string) => {
    try {
      window.open(await getEvidenceSignedUrl(fileKey), '_blank', 'noopener,noreferrer')
    } catch (err) {
      toast({ title: tr('mediator.mediatorworkspace.lien_indisponible'), description: apiErrorMessage(err, 'Preuve inaccessible'), variant: 'destructive' })
    }
  }

  const row = (d: DisputeSummary) => (
    <button
      key={d.id}
      type="button"
      onClick={() => void open(d.id)}
      className={cn(
        'w-full text-left rounded-lg border p-3 hover:border-orange-300 transition-colors',
        selected?.id === d.id && 'border-orange-400 bg-orange-50/40',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">{disputeCauseLabel(d.cause)}</p>
          <p className="text-xs font-mono text-orange-600">{d.reference}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{disputeStatusLabel(d.status)}</p>
        </div>
        <Badge className={cn('border shrink-0', PRIORITY_CLASS[d.priority] ?? PRIORITY_CLASS.NORMAL)}>{d.priority}</Badge>
      </div>
    </button>
  )

  const list = (items: DisputeSummary[], empty: string) =>
    items.length === 0 ? <p className="text-sm text-muted-foreground py-4 text-center">{empty}</p> : <div className="space-y-2">{items.map(row)}</div>

  return (
    <div className="space-y-4" data-testid="mediator-workspace">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Gavel className="w-5 h-5 text-orange-500" />
          <h1 className="text-lg font-bold">{t('mediator.mediatorworkspace.espace_mediateur')}</h1>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={cn('w-4 h-4 mr-1', loading && 'animate-spin')} /> {t('admin.actualiser')}
        </Button>
      </div>

      <Tabs defaultValue="disputes">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="disputes" className="gap-2"><Gavel className="w-4 h-4" /> {t('mediator.mediatorworkspace.litiges')}</TabsTrigger>
          <TabsTrigger value="incidents" className="gap-2"><AlertTriangle className="w-4 h-4" /> {t('mediator.mediatorworkspace.incidents')}</TabsTrigger>
        </TabsList>

        <TabsContent value="disputes" className="mt-4">
          {loading ? (
            <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 animate-spin text-orange-500" /></div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
              <Tabs defaultValue="unassigned">
                <TabsList className="grid w-full grid-cols-4">
                  <TabsTrigger value="unassigned">{t('mediator.mediatorworkspace.a_prendre', { length: queues.unassigned.length })}</TabsTrigger>
                  <TabsTrigger value="mine">{t('mediator.mediatorworkspace.les_miens', { length: queues.mine.length })}</TabsTrigger>
                  <TabsTrigger value="others">{t('mediator.mediatorworkspace.collegues', { length: queues.others.length })}</TabsTrigger>
                  <TabsTrigger value="closed">{t('mediator.mediatorworkspace.clos', { length: queues.closed.length })}</TabsTrigger>
                </TabsList>
                <TabsContent value="unassigned" className="mt-3">{list(queues.unassigned, tr('mediator.mediatorworkspace.aucun_litige_en_attente_de'))}</TabsContent>
                <TabsContent value="mine" className="mt-3">{list(queues.mine, tr('mediator.mediatorworkspace.vous_n_avez_aucun_litige'))}</TabsContent>
                <TabsContent value="others" className="mt-3">{list(queues.others, tr('mediator.mediatorworkspace.aucun_litige_chez_vos_collegues'))}</TabsContent>
                <TabsContent value="closed" className="mt-3">{list(queues.closed, tr('mediator.mediatorworkspace.aucun_litige_clos'))}</TabsContent>
              </Tabs>

              <div>
                {!selected ? (
                  <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">{t('mediator.mediatorworkspace.selectionnez_un_litige')}</CardContent></Card>
                ) : (
                  <div className="space-y-4" data-testid="dispute-case">
                    <Card>
                      <CardHeader>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <CardTitle className="text-base">{disputeCauseLabel(selected.cause)}</CardTitle>
                            <CardDescription className="font-mono">{selected.reference}</CardDescription>
                          </div>
                          <Badge className="border">{disputeStatusLabel(selected.status)}</Badge>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-3 text-sm">
                        <p>{selected.description}</p>
                        <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                          <div>{t('mediator.mediatorworkspace.plaignant')}<br /><span className="text-foreground font-mono">{selected.claimantId.slice(0, 8)} ({selected.claimantType})</span></div>
                          <div>{t('mediator.mediatorworkspace.defendeur')}<br /><span className="text-foreground font-mono">{selected.respondentId.slice(0, 8)} ({selected.respondentType})</span></div>
                          <div>{t('mediator.mediatorworkspace.mission')}<br /><span className="text-foreground font-mono">{selected.missionId?.slice(0, 8) ?? '—'}</span></div>
                          <div>{t('mediator.mediatorworkspace.echeance')}<br /><span className="text-foreground">{selected.deadline ? new Date(selected.deadline).toLocaleString('fr-FR') : '—'}</span></div>
                        </div>
                        {selected.resolution && (
                          <div className="rounded-lg border p-3"><p className="font-semibold">{t('mediator.mediatorworkspace.decision')}</p><p className="text-muted-foreground mt-1">{selected.resolution.summary || selected.resolution.type}</p></div>
                        )}
                        {selected.compensation && (
                          <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-green-900">
                            {t('mediator.mediatorworkspace.indemnisation')} {selected.compensation.formatted || `${selected.compensation.amount} ${selected.compensation.currency}`}
                          </div>
                        )}
                        <div className="flex flex-wrap gap-2">
                          {can('assign-self') && (
                            <Button size="sm" disabled={busy} onClick={() => void act('Litige pris en charge', () => assignMediator(selected.id, actorId))}>{t('mediator.mediatorworkspace.prendre_en_charge')}</Button>
                          )}
                          {can('start') && (
                            <Button size="sm" disabled={busy} onClick={() => void act(tr('mediator.mediatorworkspace.mediation_demarree'), () => startMediation(selected.id))}>{t('mediator.mediatorworkspace.demarrer_la_mediation')}</Button>
                          )}
                        </div>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader><CardTitle className="text-sm">{t('mediator.mediatorworkspace.preuves')}{(selected.evidences ?? []).length})</CardTitle></CardHeader>
                      <CardContent className="space-y-2">
                        {(selected.evidences ?? []).length === 0 && <p className="text-sm text-muted-foreground">{t('mediator.mediatorworkspace.aucune_preuve')}</p>}
                        {(selected.evidences ?? []).map((ev) => (
                          <div key={ev.id} className="flex items-center justify-between gap-2 text-sm border rounded-lg p-2">
                            <div>
                              <p className="font-medium">{ev.type} {ev.verified && <span className="text-green-600 text-xs">{t('mediator.mediatorworkspace.verifiee')}</span>}</p>
                              <p className="text-xs text-muted-foreground">{ev.description || ev.fileKey}</p>
                            </div>
                            <div className="flex gap-2">
                              <Button variant="outline" size="sm" onClick={() => void openEvidence(ev.fileKey)}>{t('mediator.mediatorworkspace.ouvrir')}</Button>
                              {!ev.verified && actions.length > 0 && (
                                <Button variant="outline" size="sm" disabled={busy}
                                  onClick={() => void act(tr('mediator.mediatorworkspace.preuve_verifiee'), async () => { await verifyEvidence(selected.id, ev.id, actorId); return getDisputeById(selected.id) })}>
                                  {t('mediator.mediatorworkspace.verifier')}
                                </Button>
                              )}
                            </div>
                          </div>
                        ))}
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader><CardTitle className="text-sm">{t('app.echanges')}</CardTitle></CardHeader>
                      <CardContent className="space-y-2">
                        {visibleComments(selected.comments, true).map((c) => (
                          <div key={c.id} className={cn('rounded-lg border p-2 text-sm', c.internal ? 'bg-yellow-50 border-yellow-200' : 'bg-muted')}>
                            <p className="text-xs text-muted-foreground mb-1">{c.authorType}{c.internal ? ' · note interne' : ''}</p>
                            <p className="whitespace-pre-wrap">{c.content}</p>
                          </div>
                        ))}
                        {can('comment') && (
                          <>
                            <Textarea rows={2} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t('mediator.mediatorworkspace.message_aux_parties_ou_note')} />
                            <div className="flex items-center gap-3">
                              <label className="flex items-center gap-2 text-xs">
                                <input type="checkbox" checked={internalNote} onChange={(e) => setInternalNote(e.target.checked)} /> {t('mediator.mediatorworkspace.note_interne_invisible_des_parties')}
                              </label>
                              <Button size="sm" disabled={busy || !message.trim()}
                                onClick={() => void act(tr('mediator.mediatorworkspace.message_publie'), async () => {
                                  const d = await postMediatorComment(selected.id, { authorId: actorId, content: message.trim(), internal: internalNote })
                                  setMessage('')
                                  return d
                                })}>{t('user.publier')}</Button>
                            </div>
                          </>
                        )}
                      </CardContent>
                    </Card>

                    {can('rule') && (
                      <Card>
                        <CardHeader><CardTitle className="text-sm">{t('mediator.mediatorworkspace.rendre_une_decision')}</CardTitle></CardHeader>
                        <CardContent className="space-y-2">
                          <select className="w-full rounded-md border bg-background p-2 text-sm" value={resolutionType} onChange={(e) => setResolutionType(e.target.value)} aria-label={t('mediator.mediatorworkspace.type_de_decision')}>
                            <option value="">{t('mediator.mediatorworkspace.type_de_decision_2')}</option>
                            {RESOLUTION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                          </select>
                          {RESOLUTION_OPTIONS.find((o) => o.value === resolutionType)?.compensation && (
                            <div className="grid grid-cols-2 gap-2">
                              <div><Label className="text-xs">{t('mediator.mediatorworkspace.montant_xaf')}</Label><Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" /></div>
                              <div><Label className="text-xs">{t('mediator.mediatorworkspace.beneficiaire_acteur')}</Label><Input value={beneficiaryId} onChange={(e) => setBeneficiaryId(e.target.value)} placeholder={selected.claimantId} /></div>
                            </div>
                          )}
                          <Textarea rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder={t('mediator.mediatorworkspace.motivation_de_la_decision')} />
                          <Button size="sm" disabled={busy} onClick={submitRuling}>{t('mediator.mediatorworkspace.rendre_la_decision')}</Button>
                        </CardContent>
                      </Card>
                    )}

                    {can('confirm-compensation') && (
                      <Card>
                        <CardHeader><CardTitle className="text-sm">{t('mediator.mediatorworkspace.confirmer_le_paiement_de_l')}</CardTitle></CardHeader>
                        <CardContent className="space-y-2">
                          <Input value={paymentReference} onChange={(e) => setPaymentReference(e.target.value)} placeholder={t('mediator.mediatorworkspace.reference_de_paiement')} />
                          <Button size="sm" disabled={busy || !paymentReference.trim()} onClick={() => void act(tr('mediator.mediatorworkspace.indemnisation_confirmee'), () => confirmCompensation(selected.id, paymentReference.trim()))}>{t('admin.confirmer')}</Button>
                        </CardContent>
                      </Card>
                    )}

                    {(can('escalate') || can('close')) && (
                      <Card>
                        <CardHeader><CardTitle className="text-sm">{t('mediator.mediatorworkspace.escalader_ou_clore')}</CardTitle></CardHeader>
                        <CardContent className="space-y-2">
                          <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('mediator.mediatorworkspace.motif_obligatoire')} />
                          <div className="flex flex-wrap items-center gap-2">
                            {can('escalate') && (
                              <Button size="sm" variant="outline" disabled={busy || !reason.trim()} onClick={() => void act(tr('mediator.mediatorworkspace.litige_escalade'), () => escalateDispute(selected.id, { escalatedBy: actorId, reason: reason.trim() }))}>{t('mediator.mediatorworkspace.escalader_a_l_arbitrage')}</Button>
                            )}
                            {can('close') && (
                              <>
                                <select className="rounded-md border bg-background p-1.5 text-sm" value={closureType} onChange={(e) => setClosureType(e.target.value)} aria-label={t('mediator.mediatorworkspace.type_de_cloture')}>
                                  {CLOSURE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                                </select>
                                <Button size="sm" variant="destructive" disabled={busy || !reason.trim()} onClick={() => void act('Litige clos', () => closeDispute(selected.id, { closureType, summary: reason.trim(), closedBy: actorId }))}>{t('mediator.mediatorworkspace.clore')}</Button>
                              </>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="incidents" className="mt-4 space-y-2">
          {incidents.length === 0 && <p className="text-sm text-muted-foreground text-center py-6">{t('mediator.mediatorworkspace.aucun_incident')}</p>}
          {incidents.map((inc) => (
            <Card key={inc.id}>
              <CardContent className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">{incidentTypeLabel(inc.type)}</p>
                  <p className="text-xs font-mono text-orange-600">{inc.referenceCode} · {inc.status}</p>
                  <p className="text-xs text-muted-foreground">{inc.description}</p>
                </div>
                <div className="flex gap-2 shrink-0">
                  {incidentManageActions(inc.status).includes('resolve') && (
                    <Button size="sm" variant="outline" disabled={busy}
                      onClick={async () => {
                        setBusy(true)
                        try { await resolveIncident(inc.id, { resolvedByActorId: actorId, resolutionMode: 'MANUAL_ADMIN_OVERRIDE' }); toast({ title: tr('mediator.mediatorworkspace.incident_resolu') }); await load() }
                        catch (err) { toast({ title: tr('billing.admindslpanel.action_refusee'), description: apiErrorMessage(err, tr('mediator.mediatorworkspace.transition_impossible')), variant: 'destructive' }) }
                        finally { setBusy(false) }
                      }}>{t('mediator.mediatorworkspace.resoudre')}</Button>
                  )}
                  {incidentManageActions(inc.status).includes('close') && (
                    <Button size="sm" disabled={busy}
                      onClick={async () => {
                        setBusy(true)
                        try { await closeIncident(inc.id, actorId); toast({ title: tr('mediator.mediatorworkspace.incident_clos') }); await load() }
                        catch (err) { toast({ title: tr('billing.admindslpanel.action_refusee'), description: apiErrorMessage(err, tr('mediator.mediatorworkspace.transition_impossible')), variant: 'destructive' }) }
                        finally { setBusy(false) }
                      }}>{t('mediator.mediatorworkspace.clore')}</Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </TabsContent>
      </Tabs>
    </div>
  )
}

export default MediatorWorkspace
