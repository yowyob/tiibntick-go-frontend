'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  FileUp,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  Scale,
  ShieldAlert,
  Trash2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import {
  attachIncidentEvidence,
  getIncidentBlockchain,
  getIncidentById,
  getIncidentTimeline,
  INCIDENT_TYPE_OPTIONS,
  incidentTypeLabel,
  IncidentBlockchainRecord,
  IncidentResponse,
  IncidentTimelineEntry,
  listMyIncidents,
  reportIncident,
} from '@/services/incidentService'
import {
  addDisputeComment,
  addDisputeEvidence,
  DISPUTE_CAUSE_OPTIONS,
  disputeCauseLabel,
  DisputeDetail,
  DisputeSummary,
  getDisputeById,
  listDisputesByClaimant,
  listMyDisputes,
  openDispute,
  withdrawDispute,
} from '@/services/disputeService'
import { getEvidenceSignedUrl, uploadEvidenceFile } from '@/services/mediaEvidenceService'

export type SupportRole = 'LIVREUR' | 'CLIENT'

export interface SupportPrefill {
  /** Préférer deliveryId Core (pas announcementId) pour incidents/disputes. */
  missionId?: string
  trackingCode?: string
  platform?: 'GO' | 'FREELANCER'
  /** Contrepartie pour ouvrir un litige (livreur pour un client, etc.) */
  respondentId?: string
  action?: 'incident' | 'dispute'
}

interface SupportHubProps {
  role: SupportRole
  actorId: string
  tenantId: string
  prefill?: SupportPrefill
  className?: string
}

type View =
  | { kind: 'list' }
  | { kind: 'create-incident' }
  | { kind: 'create-dispute' }
  | { kind: 'incident'; id: string }
  | { kind: 'dispute'; id: string }

function statusBadgeClass(status: string) {
  const s = status?.toUpperCase() ?? ''
  if (s.includes('CLOSED') || s.includes('RESOLVED') || s.includes('WITHDRAWN')) {
    return 'bg-green-100 text-green-800 border-green-200'
  }
  if (s.includes('CANCEL') || s.includes('REJECT')) {
    return 'bg-red-100 text-red-800 border-red-200'
  }
  if (s.includes('OPEN') || s.includes('DETECTED') || s.includes('ACTIVE') || s.includes('PENDING')) {
    return 'bg-amber-100 text-amber-800 border-amber-200'
  }
  return 'bg-muted text-foreground border-border'
}

function apiErrorMessage(err: unknown, fallback: string) {
  const e = err as { response?: { data?: { message?: string; error?: string } }; message?: string }
  return e?.response?.data?.message || e?.response?.data?.error || e?.message || fallback
}

export function SupportHub({ role, actorId, tenantId, prefill, className }: SupportHubProps) {
  const { toast } = useToast()
  const canCreateIncident = role === 'LIVREUR'
  const canCreateDispute = true

  const [section, setSection] = useState<'incidents' | 'disputes'>(
    prefill?.action === 'dispute' ? 'disputes' : 'incidents',
  )
  const [view, setView] = useState<View>(() => {
    if (prefill?.action === 'incident' && canCreateIncident) return { kind: 'create-incident' }
    if (prefill?.action === 'dispute') return { kind: 'create-dispute' }
    return { kind: 'list' }
  })

  const [incidents, setIncidents] = useState<IncidentResponse[]>([])
  const [disputes, setDisputes] = useState<DisputeSummary[]>([])
  const [loadingList, setLoadingList] = useState(false)

  const [incidentDetail, setIncidentDetail] = useState<IncidentResponse | null>(null)
  const [timeline, setTimeline] = useState<IncidentTimelineEntry[]>([])
  const [chain, setChain] = useState<IncidentBlockchainRecord[]>([])
  const [disputeDetail, setDisputeDetail] = useState<DisputeDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const [incType, setIncType] = useState<string>(INCIDENT_TYPE_OPTIONS[0].value)
  const [incDesc, setIncDesc] = useState('')
  const [incMissionId, setIncMissionId] = useState(prefill?.missionId ?? '')
  const [incPlatform, setIncPlatform] = useState<'GO' | 'FREELANCER'>(prefill?.platform ?? 'FREELANCER')
  const [submitting, setSubmitting] = useState(false)

  const [dispCause, setDispCause] = useState<string>(DISPUTE_CAUSE_OPTIONS[1].value)
  const [dispDesc, setDispDesc] = useState('')
  const [dispMissionId, setDispMissionId] = useState(prefill?.missionId ?? '')
  const [dispRespondentId, setDispRespondentId] = useState(prefill?.respondentId ?? '')
  const [comment, setComment] = useState('')
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null)
  const [evidenceDesc, setEvidenceDesc] = useState('')

  useEffect(() => {
    if (prefill?.missionId) {
      setIncMissionId(prefill.missionId)
      setDispMissionId(prefill.missionId)
    }
    if (prefill?.respondentId) setDispRespondentId(prefill.respondentId)
    if (prefill?.platform) setIncPlatform(prefill.platform)
    if (prefill?.action === 'incident' && canCreateIncident) {
      setSection('incidents')
      setView({ kind: 'create-incident' })
    } else if (prefill?.action === 'dispute') {
      setSection('disputes')
      setView({ kind: 'create-dispute' })
    }
  }, [prefill?.missionId, prefill?.respondentId, prefill?.platform, prefill?.action, canCreateIncident])

  const loadLists = useCallback(async () => {
    if (!tenantId || !actorId) return
    setLoadingList(true)
    try {
      const [inc, dispPage, byClaimant] = await Promise.all([
        listMyIncidents({ tenantId }).catch(() => [] as IncidentResponse[]),
        listMyDisputes().catch(() => ({ content: [] as DisputeSummary[] })),
        listDisputesByClaimant(actorId).catch(() => [] as DisputeSummary[]),
      ])
      setIncidents(inc)
      const merged = new Map<string, DisputeSummary>()
      ;[...(dispPage.content ?? []), ...byClaimant].forEach((d) => merged.set(d.id, d))
      setDisputes(Array.from(merged.values()))
    } catch (err) {
      toast({
        title: 'Erreur',
        description: apiErrorMessage(err, 'Impossible de charger le support'),
        variant: 'destructive',
      })
    } finally {
      setLoadingList(false)
    }
  }, [tenantId, actorId, toast])

  useEffect(() => {
    if (view.kind === 'list') void loadLists()
  }, [view.kind, loadLists])

  const openIncident = async (id: string) => {
    setView({ kind: 'incident', id })
    setDetailLoading(true)
    try {
      const [detail, tl, bc] = await Promise.all([
        getIncidentById(id),
        getIncidentTimeline(id).catch(() => []),
        getIncidentBlockchain(id).catch(() => []),
      ])
      setIncidentDetail(detail)
      setTimeline(tl)
      setChain(bc)
    } catch (err) {
      toast({
        title: 'Incident introuvable',
        description: apiErrorMessage(err, 'Accès refusé ou dossier inexistant'),
        variant: 'destructive',
      })
      setView({ kind: 'list' })
    } finally {
      setDetailLoading(false)
    }
  }

  const openDisputeDetail = async (id: string) => {
    setView({ kind: 'dispute', id })
    setDetailLoading(true)
    try {
      const detail = await getDisputeById(id)
      setDisputeDetail(detail)
    } catch (err) {
      toast({
        title: 'Litige introuvable',
        description: apiErrorMessage(err, 'Accès refusé ou dossier inexistant'),
        variant: 'destructive',
      })
      setView({ kind: 'list' })
    } finally {
      setDetailLoading(false)
    }
  }

  const handleReportIncident = async () => {
    if (!incMissionId.trim() || !incDesc.trim()) {
      toast({ title: 'Champs requis', description: 'Mission et description sont obligatoires', variant: 'destructive' })
      return
    }
    setSubmitting(true)
    try {
      const created = await reportIncident({
        tenantId,
        agencyId: null,
        missionId: incMissionId.trim(),
        platform: incPlatform,
        type: incType,
        description: prefill?.trackingCode
          ? `${incDesc.trim()}\n\n[trackingCode=${prefill.trackingCode}]`
          : incDesc.trim(),
        reportedByActorId: actorId,
        reportedByRole: 'FREELANCER_DRIVER',
      })
      toast({ title: 'Incident déclaré', description: `Réf. ${created.referenceCode}` })
      setIncDesc('')
      await openIncident(created.id)
    } catch (err) {
      toast({
        title: 'Échec de la déclaration',
        description: apiErrorMessage(err, 'Impossible de créer l’incident'),
        variant: 'destructive',
      })
    } finally {
      setSubmitting(false)
    }
  }

  const handleOpenDispute = async () => {
    if (!dispDesc.trim()) {
      toast({
        title: 'Champs requis',
        description: 'La description est obligatoire',
        variant: 'destructive',
      })
      return
    }
    if (role === 'CLIENT' && !dispRespondentId.trim()) {
      toast({
        title: 'Champs requis',
        description: 'Identifiant du livreur (contrepartie) obligatoire',
        variant: 'destructive',
      })
      return
    }
    setSubmitting(true)
    try {
      const isClient = role === 'CLIENT'
      const respondentId = dispRespondentId.trim() || (!isClient ? tenantId : '')
      if (!respondentId) {
        toast({
          title: 'Champs requis',
          description: 'Identifiant de la contrepartie obligatoire',
          variant: 'destructive',
        })
        setSubmitting(false)
        return
      }
      const missionId = dispMissionId.trim() || undefined
      const created = await openDispute({
        cause: dispCause,
        category: isClient ? 'MISSION_GO' : 'FREELANCER_CLAIM',
        priority: 'NORMAL',
        claimantId: actorId,
        claimantType: isClient ? 'CLIENT' : 'FREELANCER',
        respondentId,
        respondentType: isClient ? 'FREELANCER' : 'PLATFORM',
        missionId,
        trackingCode: prefill?.trackingCode || null,
        packageId: null,
        description: dispDesc.trim(),
      })
      toast({ title: 'Litige ouvert', description: `Réf. ${created.reference}` })
      setDispDesc('')
      await openDisputeDetail(created.id)
    } catch (err) {
      toast({
        title: 'Échec de l’ouverture',
        description: apiErrorMessage(err, 'Impossible d’ouvrir le litige'),
        variant: 'destructive',
      })
    } finally {
      setSubmitting(false)
    }
  }

  const handleAttachIncidentEvidence = async () => {
    if (!evidenceFile || view.kind !== 'incident') return
    setSubmitting(true)
    try {
      const uploaded = await uploadEvidenceFile(evidenceFile)
      const mime = evidenceFile.type || 'application/octet-stream'
      const evidenceType = mime.startsWith('video/') ? 'VIDEO' : mime.startsWith('image/') ? 'PHOTO' : 'DOCUMENT_SCAN'
      await attachIncidentEvidence(view.id, {
        evidenceType,
        fileUrl: uploaded.fileId,
        mimeType: mime,
        capturedByActorId: actorId,
        capturedByRole: 'FREELANCER_DRIVER',
      })
      toast({ title: 'Preuve ajoutée' })
      setEvidenceFile(null)
      await openIncident(view.id)
    } catch (err) {
      toast({
        title: 'Upload échoué',
        description: apiErrorMessage(err, 'Impossible d’ajouter la preuve'),
        variant: 'destructive',
      })
    } finally {
      setSubmitting(false)
    }
  }

  const handleAttachDisputeEvidence = async () => {
    if (!evidenceFile || view.kind !== 'dispute' || !disputeDetail) return
    setSubmitting(true)
    try {
      const uploaded = await uploadEvidenceFile(evidenceFile)
      const mime = evidenceFile.type || 'application/octet-stream'
      const evidenceType = mime.startsWith('video/') ? 'VIDEO' : mime.startsWith('image/') ? 'PHOTO' : 'DOCUMENT'
      const submitterType =
        disputeDetail.claimantId === actorId ? 'CLAIMANT' : 'RESPONDENT'
      await addDisputeEvidence(view.id, {
        submittedBy: actorId,
        submitterType,
        evidenceType,
        fileKey: uploaded.fileId,
        description: evidenceDesc.trim() || undefined,
      })
      toast({ title: 'Preuve ajoutée' })
      setEvidenceFile(null)
      setEvidenceDesc('')
      await openDisputeDetail(view.id)
    } catch (err) {
      toast({
        title: 'Upload échoué',
        description: apiErrorMessage(err, 'Impossible d’ajouter la preuve'),
        variant: 'destructive',
      })
    } finally {
      setSubmitting(false)
    }
  }

  const handleComment = async () => {
    if (!comment.trim() || view.kind !== 'dispute' || !disputeDetail) return
    setSubmitting(true)
    try {
      const authorType = disputeDetail.claimantId === actorId ? 'CLAIMANT' : 'RESPONDENT'
      const updated = await addDisputeComment(view.id, {
        authorId: actorId,
        authorType,
        content: comment.trim(),
      })
      setDisputeDetail(updated)
      setComment('')
      toast({ title: 'Commentaire publié' })
    } catch (err) {
      toast({
        title: 'Échec',
        description: apiErrorMessage(err, 'Impossible d’ajouter le commentaire'),
        variant: 'destructive',
      })
    } finally {
      setSubmitting(false)
    }
  }

  const handleWithdraw = async () => {
    if (view.kind !== 'dispute' || !disputeDetail) return
    if (disputeDetail.claimantId !== actorId) {
      toast({ title: 'Non autorisé', description: 'Seul le demandeur peut retirer le litige', variant: 'destructive' })
      return
    }
    setSubmitting(true)
    try {
      await withdrawDispute(view.id, actorId)
      toast({ title: 'Litige retiré' })
      setView({ kind: 'list' })
    } catch (err) {
      toast({
        title: 'Échec',
        description: apiErrorMessage(err, 'Impossible de retirer le litige'),
        variant: 'destructive',
      })
    } finally {
      setSubmitting(false)
    }
  }

  const openSignedUrl = async (fileId: string) => {
    try {
      const url = await getEvidenceSignedUrl(fileId)
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      toast({
        title: 'Lien indisponible',
        description: apiErrorMessage(err, 'Impossible d’ouvrir la preuve'),
        variant: 'destructive',
      })
    }
  }

  return (
    <div className={cn('space-y-4', className)}>
      {(!actorId || !tenantId) && (
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="py-4 text-sm text-amber-900">
            Session Core incomplète :{' '}
            {!actorId && <strong>actorId</strong>}
            {!actorId && !tenantId && ' et '}
            {!tenantId && <strong>tenantId</strong>}{' '}
            manquant{!actorId && !tenantId ? 's' : ''}. Reconnectez-vous pour appeler TiiBnTick Core.
          </CardContent>
        </Card>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-orange-500" />
            Support
          </h2>
          <p className="text-sm text-muted-foreground">
            {role === 'LIVREUR'
              ? 'Déclarez un incident ou suivez vos litiges sur vos missions.'
              : 'Consultez les incidents liés à vos envois et ouvrez un litige si besoin.'}
          </p>
        </div>
        {view.kind === 'list' && (
          <Button variant="outline" size="sm" onClick={() => void loadLists()} disabled={loadingList}>
            <RefreshCw className={cn('w-4 h-4 mr-2', loadingList && 'animate-spin')} />
            Actualiser
          </Button>
        )}
      </div>

      {view.kind !== 'list' && (
        <Button variant="ghost" size="sm" className="gap-2 -ml-2" onClick={() => setView({ kind: 'list' })}>
          <ArrowLeft className="w-4 h-4" /> Retour à la liste
        </Button>
      )}

      {view.kind === 'list' && (
        <Tabs
          value={section}
          onValueChange={(v) => setSection(v as 'incidents' | 'disputes')}
          className="w-full"
        >
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="incidents" className="gap-2">
              <AlertTriangle className="w-4 h-4" /> Incidents
            </TabsTrigger>
            <TabsTrigger value="disputes" className="gap-2">
              <Scale className="w-4 h-4" /> Litiges
            </TabsTrigger>
          </TabsList>

          <TabsContent value="incidents" className="space-y-3 mt-4">
            <div className="flex justify-end">
              {canCreateIncident ? (
                <Button
                  size="sm"
                  className="bg-gradient-to-r from-orange-500 to-amber-500 text-white"
                  onClick={() => setView({ kind: 'create-incident' })}
                >
                  <Plus className="w-4 h-4 mr-1" /> Signaler un incident
                </Button>
              ) : (
                <p className="text-xs text-muted-foreground">
                  La déclaration d’incident est réservée au livreur. Vous pouvez consulter les dossiers visibles pour vous.
                </p>
              )}
            </div>
            {loadingList ? (
              <div className="flex justify-center py-12">
                <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
              </div>
            ) : incidents.length === 0 ? (
              <Card>
                <CardContent className="py-10 text-center text-sm text-muted-foreground">
                  Aucun incident pour le moment.
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-3">
                {incidents.map((inc) => (
                  <button
                    key={inc.id}
                    type="button"
                    onClick={() => void openIncident(inc.id)}
                    className="text-left rounded-xl border border-border bg-card p-4 hover:border-orange-300 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-sm">{incidentTypeLabel(inc.type)}</p>
                        <p className="text-xs font-mono text-orange-600 mt-0.5">{inc.referenceCode}</p>
                        <p className="text-xs text-muted-foreground mt-2 line-clamp-2">{inc.description}</p>
                      </div>
                      <Badge className={cn('border shrink-0', statusBadgeClass(inc.status))}>{inc.status}</Badge>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="disputes" className="space-y-3 mt-4">
            <div className="flex justify-end">
              {canCreateDispute && (
                <Button
                  size="sm"
                  className="bg-gradient-to-r from-orange-500 to-amber-500 text-white"
                  onClick={() => setView({ kind: 'create-dispute' })}
                >
                  <Plus className="w-4 h-4 mr-1" /> Ouvrir un litige
                </Button>
              )}
            </div>
            {loadingList ? (
              <div className="flex justify-center py-12">
                <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
              </div>
            ) : disputes.length === 0 ? (
              <Card>
                <CardContent className="py-10 text-center text-sm text-muted-foreground">
                  Aucun litige pour le moment.
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-3">
                {disputes.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => void openDisputeDetail(d.id)}
                    className="text-left rounded-xl border border-border bg-card p-4 hover:border-orange-300 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-sm">{disputeCauseLabel(d.cause)}</p>
                        <p className="text-xs font-mono text-orange-600 mt-0.5">{d.reference}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {d.category} · mission {d.missionId?.slice(0, 8) ?? '—'}
                        </p>
                      </div>
                      <Badge className={cn('border shrink-0', statusBadgeClass(d.status))}>{d.status}</Badge>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      )}

      {view.kind === 'create-incident' && canCreateIncident && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Signaler un incident</CardTitle>
            <CardDescription>La déclaration est rattachée à votre mission (annonce).</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>ID livraison Core (missionId)</Label>
              <Input
                className="mt-1.5 font-mono text-sm"
                value={incMissionId}
                onChange={(e) => setIncMissionId(e.target.value)}
                placeholder="deliveryId UUID (pas announcementId)"
              />
              {prefill?.trackingCode && (
                <p className="text-[10px] text-muted-foreground mt-1">Tracking : {prefill.trackingCode}</p>
              )}
            </div>
            <div>
              <Label>Plateforme</Label>
              <Select value={incPlatform} onValueChange={(v) => setIncPlatform(v as 'GO' | 'FREELANCER')}>
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="FREELANCER">Freelancer</SelectItem>
                  <SelectItem value="GO">Go</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Type</Label>
              <Select value={incType} onValueChange={setIncType}>
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {INCIDENT_TYPE_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Description</Label>
              <Textarea className="mt-1.5" rows={4} value={incDesc} onChange={(e) => setIncDesc(e.target.value)} placeholder="Décrivez la situation…" />
            </div>
            <Button
              className="w-full bg-gradient-to-r from-orange-500 to-amber-500 text-white"
              disabled={submitting}
              onClick={() => void handleReportIncident()}
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Envoyer la déclaration
            </Button>
          </CardContent>
        </Card>
      )}

      {view.kind === 'create-dispute' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Ouvrir un litige</CardTitle>
            <CardDescription>
              {role === 'CLIENT'
                ? 'Vous portez plainte contre le livreur assigné à la mission.'
                : 'Litige freelancer (paiement / conditions de mission) envers la plateforme.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>ID livraison Core (missionId, optionnel)</Label>
              <Input className="mt-1.5 font-mono text-sm" value={dispMissionId} onChange={(e) => setDispMissionId(e.target.value)} placeholder="deliveryId UUID" />
            </div>
            <div>
              <Label>{role === 'CLIENT' ? 'ID livreur (respondent)' : 'ID plateforme / contrepartie'}</Label>
              <Input
                className="mt-1.5 font-mono text-sm"
                value={dispRespondentId}
                onChange={(e) => setDispRespondentId(e.target.value)}
                placeholder={role === 'CLIENT' ? 'assignedDeliveryPersonId' : 'UUID contrepartie'}
              />
            </div>
            <div>
              <Label>Motif</Label>
              <Select value={dispCause} onValueChange={setDispCause}>
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {DISPUTE_CAUSE_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Description</Label>
              <Textarea className="mt-1.5" rows={4} value={dispDesc} onChange={(e) => setDispDesc(e.target.value)} />
            </div>
            <Button
              className="w-full bg-gradient-to-r from-orange-500 to-amber-500 text-white"
              disabled={submitting}
              onClick={() => void handleOpenDispute()}
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Ouvrir le litige
            </Button>
          </CardContent>
        </Card>
      )}

      {view.kind === 'incident' && (
        detailLoading || !incidentDetail ? (
          <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 animate-spin text-orange-500" /></div>
        ) : (
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">{incidentTypeLabel(incidentDetail.type)}</CardTitle>
                    <CardDescription className="font-mono">{incidentDetail.referenceCode}</CardDescription>
                  </div>
                  <Badge className={cn('border', statusBadgeClass(incidentDetail.status))}>{incidentDetail.status}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <p>{incidentDetail.description}</p>
                <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                  <div>Mission<br /><span className="font-mono text-foreground">{incidentDetail.missionId}</span></div>
                  <div>Sévérité<br /><span className="text-foreground">{incidentDetail.severity ?? '—'}</span></div>
                  <div>Signalé le<br /><span className="text-foreground">{incidentDetail.reportedAt ? new Date(incidentDetail.reportedAt).toLocaleString('fr-FR') : '—'}</span></div>
                  <div>Tracking<br /><span className="text-foreground">{incidentDetail.trackingCode || '—'}</span></div>
                </div>
              </CardContent>
            </Card>

            {canCreateIncident && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm flex items-center gap-2"><FileUp className="w-4 h-4" /> Ajouter une preuve</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Input type="file" accept="image/*,video/*,.pdf" onChange={(e) => setEvidenceFile(e.target.files?.[0] ?? null)} />
                  <Button size="sm" disabled={!evidenceFile || submitting} onClick={() => void handleAttachIncidentEvidence()}>
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                    Envoyer la preuve
                  </Button>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader><CardTitle className="text-sm">Timeline</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {timeline.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucun événement.</p>
                ) : (
                  timeline.map((t) => (
                    <div key={t.id} className="border-l-2 border-orange-200 pl-3 py-1">
                      <p className="text-sm font-medium">{t.eventType}</p>
                      <p className="text-xs text-muted-foreground">{t.occurredAt ? new Date(t.occurredAt).toLocaleString('fr-FR') : ''}</p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {chain.length > 0 && (
              <Card>
                <CardHeader><CardTitle className="text-sm">Ancrage blockchain</CardTitle></CardHeader>
                <CardContent className="space-y-2">
                  {chain.map((b) => (
                    <div key={b.id} className="text-xs font-mono bg-muted rounded-lg p-2 break-all">
                      #{b.blockIndex} · {b.eventType} · {b.verified ? 'vérifié' : 'non vérifié'}
                      <div className="text-muted-foreground mt-1">{b.currentHash}</div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </div>
        )
      )}

      {view.kind === 'dispute' && (
        detailLoading || !disputeDetail ? (
          <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 animate-spin text-orange-500" /></div>
        ) : (
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">{disputeCauseLabel(disputeDetail.cause)}</CardTitle>
                    <CardDescription className="font-mono">{disputeDetail.reference}</CardDescription>
                  </div>
                  <Badge className={cn('border', statusBadgeClass(disputeDetail.status))}>{disputeDetail.status}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <p>{disputeDetail.description}</p>
                <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                  <div>Priorité<br /><span className="text-foreground">{disputeDetail.priority}</span></div>
                  <div>Catégorie<br /><span className="text-foreground">{disputeDetail.category}</span></div>
                  <div>Déposé le<br /><span className="text-foreground">{disputeDetail.filedAt ? new Date(disputeDetail.filedAt).toLocaleString('fr-FR') : '—'}</span></div>
                  <div>Échéance<br /><span className="text-foreground">{disputeDetail.deadline ? new Date(disputeDetail.deadline).toLocaleString('fr-FR') : '—'}</span></div>
                </div>
                {disputeDetail.sla && (
                  <div className="rounded-lg bg-muted p-3 text-xs">
                    SLA · réponse {disputeDetail.sla.responseBreached ? 'dépassée' : 'OK'} · résolution{' '}
                    {disputeDetail.sla.resolutionBreached ? 'dépassée' : 'OK'}
                  </div>
                )}
                {disputeDetail.resolution && (
                  <div className="rounded-lg border border-border p-3 text-sm">
                    <p className="font-semibold">Résolution</p>
                    <p className="text-muted-foreground mt-1">{disputeDetail.resolution.summary || disputeDetail.resolution.type}</p>
                  </div>
                )}
                {disputeDetail.compensation && (
                  <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-900">
                    Indemnisation : {disputeDetail.compensation.formatted || `${disputeDetail.compensation.amount} ${disputeDetail.compensation.currency}`}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm flex items-center gap-2"><FileUp className="w-4 h-4" /> Preuves</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {(disputeDetail.evidences ?? []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucune preuve.</p>
                ) : (
                  (disputeDetail.evidences ?? []).map((ev) => (
                    <div key={ev.id} className="flex items-center justify-between gap-2 text-sm border rounded-lg p-2">
                      <div>
                        <p className="font-medium">{ev.type}</p>
                        <p className="text-xs text-muted-foreground">{ev.description || ev.fileKey}</p>
                      </div>
                      <Button variant="outline" size="sm" onClick={() => void openSignedUrl(ev.fileKey)}>Ouvrir</Button>
                    </div>
                  ))
                )}
                <Input type="file" accept="image/*,video/*,.pdf" onChange={(e) => setEvidenceFile(e.target.files?.[0] ?? null)} />
                <Input placeholder="Description (optionnel)" value={evidenceDesc} onChange={(e) => setEvidenceDesc(e.target.value)} />
                <Button size="sm" disabled={!evidenceFile || submitting} onClick={() => void handleAttachDisputeEvidence()}>
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                  Ajouter une preuve
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm flex items-center gap-2"><MessageSquare className="w-4 h-4" /> Commentaire</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Votre message…" />
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={!comment.trim() || submitting} onClick={() => void handleComment()}>
                    Publier
                  </Button>
                  {disputeDetail.claimantId === actorId && (
                    <Button size="sm" variant="destructive" disabled={submitting} onClick={() => void handleWithdraw()}>
                      <Trash2 className="w-4 h-4 mr-1" /> Retirer le litige
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        )
      )}
    </div>
  )
}

export default SupportHub
