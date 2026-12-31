'use client'

import { CopyCode } from '@/components/ui/copy-code'
import { useT } from '@/context/I18nContext'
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
import { visibleComments } from '@/lib/mediation'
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
  declarableIncidentTypes,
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
import { PageHeader } from '@/components/ui/layout'
import { disputeCategoryLabel, disputePriorityLabel, disputeStatusLabel, incidentEventLabel, incidentSeverityLabel, incidentStatusLabel } from '@/lib/supportLabels'
import { formatDateTime } from '@/lib/formatDate'
import { errorStatus, errorText } from '@/lib/client/errors'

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

/** Une livraison que la personne peut signaler ou contester : elle la choisit dans une liste, sans jamais saisir d'identifiant. */
export interface SupportMission {
  id: string
  label: string
  platform: 'GO' | 'FREELANCER'
  trackingCode?: string
  /** Le livreur de la livraison (contrepartie d'un litige ouvert par le client). */
  counterpartId?: string
}

interface SupportHubProps {
  /** Les livraisons proposées dans les formulaires d'incident et de litige. */
  missions?: SupportMission[]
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

/** Cause réelle du refus (enveloppe du Core, `detail`, `message`…), jamais « Request failed with status code 409 ». */
function apiErrorMessage(err: unknown, fallback: string) {
  return errorText(err, fallback) || fallback
}

export function SupportHub({ role, actorId, tenantId, prefill, className, missions = [] }: SupportHubProps) {
  const tr = useT()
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

  const [incidentTypes, setIncidentTypes] = useState<{ value: string; label: string }[]>(() => [...INCIDENT_TYPE_OPTIONS])
  const [incType, setIncType] = useState<string>(INCIDENT_TYPE_OPTIONS[0].value)
  useEffect(() => {
    if (!canCreateIncident) return
    let live = true
    void declarableIncidentTypes().then((list) => {
      if (!live) return
      setIncidentTypes(list)
      setIncType((cur) => (list.some((o) => o.value === cur) ? cur : list[0].value))
    })
    return () => { live = false }
  }, [canCreateIncident])
  const [incDesc, setIncDesc] = useState('')
  const [incMissionId, setIncMissionId] = useState(prefill?.missionId ?? '')
  const [incPlatform, setIncPlatform] = useState<'GO' | 'FREELANCER'>(prefill?.platform ?? 'FREELANCER')
  const [submitting, setSubmitting] = useState(false)

  const [dispCause, setDispCause] = useState<string>(DISPUTE_CAUSE_OPTIONS[1].value)
  const [dispDesc, setDispDesc] = useState('')
  const [dispMissionId, setDispMissionId] = useState(prefill?.missionId ?? '')
  const [dispRespondentId, setDispRespondentId] = useState(prefill?.respondentId ?? '')
  // La livraison visée : celle de la liste, ou à défaut celle d'où l'on vient (lien préenregistré).
  const missionFor = (id: string): SupportMission | undefined =>
    missions.find((m) => m.id === id) ??
    (prefill?.missionId && prefill.missionId === id
      ? { id, label: prefill.trackingCode ?? '', platform: prefill.platform ?? 'FREELANCER', trackingCode: prefill.trackingCode, counterpartId: prefill.respondentId }
      : undefined)
  const missionChoices: SupportMission[] =
    prefill?.missionId && !missions.some((m) => m.id === prefill.missionId) ? [missionFor(prefill.missionId)!, ...missions] : missions
  const missionName = (m: SupportMission) => m.label || m.trackingCode || tr('support.supporthub.livraison_en_cours')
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
        // Un client n'a pas la permission `incident:read` (les incidents sont ceux du livreur) : inutile de l'interroger.
        canCreateIncident ? listMyIncidents({ tenantId }).catch(() => [] as IncidentResponse[]) : Promise.resolve([] as IncidentResponse[]),
        listMyDisputes().catch(() => ({ content: [] as DisputeSummary[] })),
        listDisputesByClaimant(actorId).catch(() => [] as DisputeSummary[]),
      ])
      setIncidents(inc)
      const merged = new Map<string, DisputeSummary>()
      ;[...(dispPage.content ?? []), ...byClaimant].forEach((d) => merged.set(d.id, d))
      setDisputes(Array.from(merged.values()))
    } catch (err) {
      toast({
        title: tr('expedition.user.quoterequeststep.erreur'),
        description: apiErrorMessage(err, tr('support.supporthub.impossible_de_charger_le_support')),
        variant: 'destructive',
      })
    } finally {
      setLoadingList(false)
    }
  }, [tenantId, actorId, toast, canCreateIncident])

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
        title: tr('support.supporthub.incident_introuvable'),
        description: apiErrorMessage(err, tr('support.supporthub.acces_refuse_ou_dossier_inexistant')),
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
        title: tr('mediator.mediatorworkspace.litige_introuvable'),
        description: apiErrorMessage(err, tr('support.supporthub.acces_refuse_ou_dossier_inexistant')),
        variant: 'destructive',
      })
      setView({ kind: 'list' })
    } finally {
      setDetailLoading(false)
    }
  }

  const handleReportIncident = async () => {
    if (!incMissionId.trim() || !incDesc.trim()) {
      toast({ title: tr('support.supporthub.champs_requis'), description: tr('support.supporthub.mission_et_description_sont_obligatoires'), variant: 'destructive' })
      return
    }
    setSubmitting(true)
    try {
      const created = await reportIncident({
        tenantId,
        agencyId: null,
        missionId: incMissionId.trim(),
        platform: missionFor(incMissionId)?.platform ?? incPlatform,
        type: incType,
        description: prefill?.trackingCode
          ? `${incDesc.trim()}\n\n[trackingCode=${prefill.trackingCode}]`
          : incDesc.trim(),
        reportedByActorId: actorId,
        reportedByRole: 'FREELANCER_DRIVER',
      })
      toast({ title: tr('support.supporthub.incident_declare'), description: tr('support.supporthub.ref', { referenceCode: created.referenceCode }) })
      setIncDesc('')
      await openIncident(created.id)
    } catch (err) {
      toast({
        title: tr('support.supporthub.echec_de_la_declaration'),
        description: apiErrorMessage(err, tr('support.supporthub.impossible_de_creer_l_incident')),
        variant: 'destructive',
      })
    } finally {
      setSubmitting(false)
    }
  }

  const handleOpenDispute = async () => {
    if (!dispDesc.trim()) {
      toast({
        title: tr('support.supporthub.champs_requis'),
        description: tr('support.supporthub.la_description_est_obligatoire'),
        variant: 'destructive',
      })
      return
    }
    const chosen = missionFor(dispMissionId)
    const respondentOf = dispRespondentId.trim() || chosen?.counterpartId || ''
    if (role === 'CLIENT' && !respondentOf) {
      toast({
        title: tr('support.supporthub.champs_requis'),
        description: tr('support.supporthub.identifiant_du_livreur_contrepartie_obligatoire'),
        variant: 'destructive',
      })
      return
    }
    setSubmitting(true)
    try {
      const isClient = role === 'CLIENT'
      const respondentId = respondentOf || (!isClient ? tenantId : '')
      if (!respondentId) {
        toast({
          title: tr('support.supporthub.champs_requis'),
          description: tr('support.supporthub.identifiant_de_la_contrepartie_obligatoire'),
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
      toast({ title: tr('support.supporthub.litige_ouvert'), description: tr('support.supporthub.ref_2', { reference: created.reference }) })
      setDispDesc('')
      await openDisputeDetail(created.id)
    } catch (err) {
      toast({
        title: tr('support.supporthub.echec_de_l_ouverture'),
        description: errorStatus(err) === 409
          ? tr('support.supporthub.litige_deja_ouvert')
          : apiErrorMessage(err, tr('support.supporthub.impossible_d_ouvrir_le_litige')),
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
      toast({ title: tr('support.supporthub.preuve_ajoutee') })
      setEvidenceFile(null)
      await openIncident(view.id)
    } catch (err) {
      toast({
        title: tr('support.supporthub.upload_echoue'),
        description: apiErrorMessage(err, tr('support.supporthub.impossible_d_ajouter_la_preuve')),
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
      toast({ title: tr('support.supporthub.preuve_ajoutee') })
      setEvidenceFile(null)
      setEvidenceDesc('')
      await openDisputeDetail(view.id)
    } catch (err) {
      toast({
        title: tr('support.supporthub.upload_echoue'),
        description: apiErrorMessage(err, tr('support.supporthub.impossible_d_ajouter_la_preuve')),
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
      toast({ title: tr('support.supporthub.commentaire_publie') })
    } catch (err) {
      toast({
        title: tr('support.supporthub.echec'),
        description: apiErrorMessage(err, tr('support.supporthub.impossible_d_ajouter_le_commentaire')),
        variant: 'destructive',
      })
    } finally {
      setSubmitting(false)
    }
  }

  const handleWithdraw = async () => {
    if (view.kind !== 'dispute' || !disputeDetail) return
    if (disputeDetail.claimantId !== actorId) {
      toast({ title: tr('support.supporthub.non_autorise'), description: tr('support.supporthub.seul_le_demandeur_peut_retirer'), variant: 'destructive' })
      return
    }
    setSubmitting(true)
    try {
      await withdrawDispute(view.id, actorId)
      toast({ title: tr('support.supporthub.litige_retire') })
      setView({ kind: 'list' })
    } catch (err) {
      toast({
        title: tr('support.supporthub.echec'),
        description: apiErrorMessage(err, tr('support.supporthub.impossible_de_retirer_le_litige')),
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
        title: tr('mediator.mediatorworkspace.lien_indisponible'),
        description: apiErrorMessage(err, tr('support.supporthub.impossible_d_ouvrir_la_preuve')),
        variant: 'destructive',
      })
    }
  }

  return (
    <div className={cn('space-y-4', className)}>
      {(!actorId || !tenantId) && (
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="py-4 text-sm text-amber-900">
            {tr('support.supporthub.session_core_incomplete')}{' '}
            {!actorId && <strong>{tr('support.supporthub.actorid')}</strong>}
            {!actorId && !tenantId && ' et '}
            {!tenantId && <strong>{tr('support.supporthub.tenantid')}</strong>}{' '}
            {tr('support.supporthub.manquant')}{!actorId && !tenantId ? 's' : ''}{tr('support.supporthub.reconnectez_vous_pour_appeler_tiibntick')}
          </CardContent>
        </Card>
      )}
      <PageHeader
        title={tr('user.support')}
        description={role === 'LIVREUR' ? tr('support.supporthub.declarez_un_incident_ou_suivez') : tr('support.supporthub.consultez_les_incidents_lies_a')}
        actions={view.kind === 'list' ? (
          <Button variant="outline" size="sm" onClick={() => void loadLists()} loading={loadingList}>
            <RefreshCw />
            {tr('admin.actualiser')}
          </Button>
        ) : undefined}
        className="mb-2"
      />

      {view.kind !== 'list' && (
        <Button variant="ghost" size="sm" className="gap-2 -ml-2" onClick={() => setView({ kind: 'list' })}>
          <ArrowLeft className="w-4 h-4" /> {tr('support.supporthub.retour_a_la_liste')}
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
              <AlertTriangle className="w-4 h-4" /> {tr('mediator.mediatorworkspace.incidents')}
            </TabsTrigger>
            <TabsTrigger value="disputes" className="gap-2">
              <Scale className="w-4 h-4" /> {tr('mediator.mediatorworkspace.litiges')}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="incidents" className="space-y-3 mt-4">
            <div className="flex justify-end">
              {canCreateIncident ? (
                <Button
                  size="sm"
                  className="bg-primary text-white"
                  onClick={() => setView({ kind: 'create-incident' })}
                >
                  <Plus className="w-4 h-4 mr-1" /> {tr('freelancer.signaler_un_incident')}
                </Button>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {tr('support.supporthub.la_declaration_d_incident_est')}
                </p>
              )}
            </div>
            {loadingList ? (
              <div className="flex justify-center py-12">
                <Loader2 className="w-8 h-8 animate-spin text-accent-strong" />
              </div>
            ) : incidents.length === 0 ? (
              <Card>
                <CardContent className="py-10 text-center text-sm text-muted-foreground">
                  {tr('support.supporthub.aucun_incident_pour_le_moment')}
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-3">
                {incidents.map((inc) => (
                  <button
                    key={inc.id}
                    type="button"
                    onClick={() => void openIncident(inc.id)}
                    className="text-left rounded-xl border border-border bg-card p-4 hover:border-accent/40 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-sm">{incidentTypeLabel(inc.type)}</p>
                        <p className="text-xs font-mono text-accent-strong mt-0.5">{inc.referenceCode}</p>
                        <p className="text-xs text-muted-foreground mt-2 line-clamp-2">{inc.description}</p>
                      </div>
                      <Badge className={cn('border shrink-0', statusBadgeClass(inc.status))}>{incidentStatusLabel(inc.status)}</Badge>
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
                  className="bg-primary text-white"
                  onClick={() => setView({ kind: 'create-dispute' })}
                >
                  <Plus className="w-4 h-4 mr-1" /> {tr('freelancer.ouvrir_un_litige')}
                </Button>
              )}
            </div>
            {loadingList ? (
              <div className="flex justify-center py-12">
                <Loader2 className="w-8 h-8 animate-spin text-accent-strong" />
              </div>
            ) : disputes.length === 0 ? (
              <Card>
                <CardContent className="py-10 text-center text-sm text-muted-foreground">
                  {tr('support.supporthub.aucun_litige_pour_le_moment')}
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-3">
                {disputes.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => void openDisputeDetail(d.id)}
                    className="text-left rounded-xl border border-border bg-card p-4 hover:border-accent/40 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-sm">{disputeCauseLabel(d.cause)}</p>
                        <p className="text-xs font-mono text-accent-strong mt-0.5">{d.reference}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {tr('support.supporthub.mission', { category: disputeCategoryLabel(d.category) })} {d.missionId?.slice(0, 8) ?? '—'}
                        </p>
                      </div>
                      <Badge className={cn('border shrink-0', statusBadgeClass(d.status))}>{disputeStatusLabel(d.status)}</Badge>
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
            <CardTitle className="text-base">{tr('freelancer.signaler_un_incident')}</CardTitle>
            <CardDescription>{tr('support.supporthub.la_declaration_est_rattachee_a')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>{tr('support.supporthub.livraison_concernee')}</Label>
              {missionChoices.length === 0 ? (
                <p className="mt-1.5 text-sm text-muted-foreground">{tr('support.supporthub.aucune_livraison_a_signaler')}</p>
              ) : (
                <Select value={incMissionId} onValueChange={setIncMissionId}>
                  <SelectTrigger className="mt-1.5" aria-label={tr('support.supporthub.livraison_concernee')}>
                    <SelectValue placeholder={tr('support.supporthub.choisir_une_livraison')} />
                  </SelectTrigger>
                  <SelectContent>
                    {missionChoices.map((m) => (
                      <SelectItem key={m.id} value={m.id}>{missionName(m)}{m.trackingCode && m.label && m.label !== m.trackingCode ? ` · ${m.trackingCode}` : ''}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div>
              <Label>{tr('support.supporthub.type')}</Label>
              <Select value={incType} onValueChange={setIncType}>
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {incidentTypes.map((o) => (
                    <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{tr('freelancer.description')}</Label>
              <Textarea className="mt-1.5" rows={4} value={incDesc} onChange={(e) => setIncDesc(e.target.value)} placeholder={tr('support.supporthub.decrivez_la_situation')} />
            </div>
            <Button
              className="w-full bg-primary text-white"
              disabled={submitting}
              onClick={() => void handleReportIncident()}
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              {tr('support.supporthub.envoyer_la_declaration')}
            </Button>
          </CardContent>
        </Card>
      )}

      {view.kind === 'create-dispute' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{tr('freelancer.ouvrir_un_litige')}</CardTitle>
            <CardDescription>
              {role === 'CLIENT'
                ? tr('support.supporthub.vous_portez_plainte_contre_le')
                : tr('support.supporthub.litige_freelancer_paiement_conditions_de')}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>{tr('support.supporthub.livraison_concernee')}</Label>
              {missionChoices.length === 0 ? (
                <p className="mt-1.5 text-sm text-muted-foreground">{tr(role === 'CLIENT' ? 'support.supporthub.aucune_livraison_a_contester' : 'support.supporthub.litige_sans_livraison')}</p>
              ) : (
                <Select value={dispMissionId} onValueChange={(v) => { setDispMissionId(v); setDispRespondentId('') }}>
                  <SelectTrigger className="mt-1.5" aria-label={tr('support.supporthub.livraison_concernee')}>
                    <SelectValue placeholder={tr('support.supporthub.choisir_une_livraison')} />
                  </SelectTrigger>
                  <SelectContent>
                    {missionChoices.map((m) => (
                      <SelectItem key={m.id} value={m.id}>{missionName(m)}{m.trackingCode && m.label && m.label !== m.trackingCode ? ` · ${m.trackingCode}` : ''}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {role === 'CLIENT' && dispMissionId && !(dispRespondentId || missionFor(dispMissionId)?.counterpartId) && (
                <p className="mt-1.5 text-xs text-muted-foreground">{tr('support.supporthub.pas_encore_de_livreur')}</p>
              )}
            </div>
            <div>
              <Label>{tr('support.supporthub.motif')}</Label>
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
              <Label>{tr('freelancer.description')}</Label>
              <Textarea className="mt-1.5" rows={4} value={dispDesc} onChange={(e) => setDispDesc(e.target.value)} />
            </div>
            <Button
              className="w-full bg-primary text-white"
              disabled={submitting}
              onClick={() => void handleOpenDispute()}
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              {tr('support.supporthub.ouvrir_le_litige')}
            </Button>
          </CardContent>
        </Card>
      )}

      {view.kind === 'incident' && (
        detailLoading || !incidentDetail ? (
          <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 animate-spin text-accent-strong" /></div>
        ) : (
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">{incidentTypeLabel(incidentDetail.type)}</CardTitle>
                    <CardDescription className="font-mono">{incidentDetail.referenceCode}</CardDescription>
                  </div>
                  <Badge className={cn('border', statusBadgeClass(incidentDetail.status))}>{incidentStatusLabel(incidentDetail.status)}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <p>{incidentDetail.description}</p>
                <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                  <div>{tr('mediator.mediatorworkspace.mission')}<br /><span className="text-foreground">{(() => { const m = missions.find((x) => x.id === incidentDetail.missionId); return m ? missionName(m) : (prefill?.missionId === incidentDetail.missionId && prefill.trackingCode) || tr('support.supporthub.livraison_en_cours') })()}</span></div>
                  <div>{tr('support.supporthub.severite')}<br /><span className="text-foreground">{incidentSeverityLabel(incidentDetail.severity)}</span></div>
                  <div>{tr('support.supporthub.signale_le')}<br /><span className="text-foreground">{formatDateTime(incidentDetail.reportedAt)}</span></div>
                  <div>{tr('support.supporthub.tracking_2')}<br />{incidentDetail.trackingCode ? <CopyCode value={incidentDetail.trackingCode} what={tr('ui.copy.what_tracking')} size="sm" /> : <span className="text-foreground">—</span>}</div>
                </div>
              </CardContent>
            </Card>

            {canCreateIncident && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm flex items-center gap-2"><FileUp className="w-4 h-4" /> {tr('support.supporthub.ajouter_une_preuve')}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Input type="file" accept="image/*,video/*,.pdf" onChange={(e) => setEvidenceFile(e.target.files?.[0] ?? null)} />
                  <Button size="sm" disabled={!evidenceFile || submitting} onClick={() => void handleAttachIncidentEvidence()}>
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                    {tr('support.supporthub.envoyer_la_preuve')}
                  </Button>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader><CardTitle className="text-sm">{tr('support.supporthub.timeline')}</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {timeline.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{tr('support.supporthub.aucun_evenement')}</p>
                ) : (
                  timeline.map((t) => (
                    <div key={t.id} className="border-l-2 border-accent/40 pl-3 py-1">
                      <p className="text-sm font-medium">{incidentEventLabel(t.eventType)}</p>
                      <p className="text-xs text-muted-foreground">{t.occurredAt ? formatDateTime(t.occurredAt) : ''}</p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {chain.length > 0 && (
              <Card>
                <CardHeader><CardTitle className="text-sm">{tr('support.supporthub.ancrage_blockchain')}</CardTitle></CardHeader>
                <CardContent className="space-y-2">
                  {chain.map((b) => (
                    <div key={b.id} className="text-xs font-mono bg-muted rounded-lg p-2 break-all">
                      #{b.blockIndex} · {incidentEventLabel(b.eventType)} · {b.verified ? tr('support.supporthub.verifie') : tr('support.supporthub.non_verifie')}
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
          <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 animate-spin text-accent-strong" /></div>
        ) : (
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">{disputeCauseLabel(disputeDetail.cause)}</CardTitle>
                    <CardDescription className="font-mono">{disputeDetail.reference}</CardDescription>
                  </div>
                  <Badge className={cn('border', statusBadgeClass(disputeDetail.status))}>{disputeStatusLabel(disputeDetail.status)}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <p>{disputeDetail.description}</p>
                <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                  <div>{tr('billing.admindslpanel.priorite_2')}<br /><span className="text-foreground">{disputePriorityLabel(disputeDetail.priority)}</span></div>
                  <div>{tr('support.supporthub.categorie')}<br /><span className="text-foreground">{disputeCategoryLabel(disputeDetail.category)}</span></div>
                  <div>{tr('support.supporthub.depose_le')}<br /><span className="text-foreground">{formatDateTime(disputeDetail.filedAt)}</span></div>
                  <div>{tr('mediator.mediatorworkspace.echeance')}<br /><span className="text-foreground">{formatDateTime(disputeDetail.deadline)}</span></div>
                </div>
                {disputeDetail.sla && (
                  <div className="rounded-lg bg-muted p-3 text-xs">
                    {tr('support.supporthub.sla_reponse')} {disputeDetail.sla.responseBreached ? tr('support.supporthub.depassee') : 'OK'} {tr('support.supporthub.resolution_2')}{' '}
                    {disputeDetail.sla.resolutionBreached ? tr('support.supporthub.depassee') : 'OK'}
                  </div>
                )}
                {disputeDetail.resolution && (
                  <div className="rounded-lg border border-border p-3 text-sm">
                    <p className="font-semibold">{tr('support.supporthub.resolution')}</p>
                    <p className="text-muted-foreground mt-1">{disputeDetail.resolution.summary || disputeDetail.resolution.type}</p>
                  </div>
                )}
                {disputeDetail.compensation && (
                  <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-900">
                    {tr('mediator.mediatorworkspace.indemnisation')} {disputeDetail.compensation.formatted || `${disputeDetail.compensation.amount} ${disputeDetail.compensation.currency}`}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm flex items-center gap-2"><FileUp className="w-4 h-4" /> {tr('app.preuves')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {(disputeDetail.evidences ?? []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">{tr('mediator.mediatorworkspace.aucune_preuve')}</p>
                ) : (
                  (disputeDetail.evidences ?? []).map((ev) => (
                    <div key={ev.id} className="flex items-center justify-between gap-2 text-sm border rounded-lg p-2">
                      <div>
                        <p className="font-medium">{ev.type}</p>
                        <p className="text-xs text-muted-foreground">{ev.description || ev.fileKey}</p>
                      </div>
                      <Button variant="outline" size="sm" onClick={() => void openSignedUrl(ev.fileKey)}>{tr('mediator.mediatorworkspace.ouvrir')}</Button>
                    </div>
                  ))
                )}
                <Input type="file" accept="image/*,video/*,.pdf" onChange={(e) => setEvidenceFile(e.target.files?.[0] ?? null)} />
                <Input placeholder={tr('support.supporthub.description_optionnel')} value={evidenceDesc} onChange={(e) => setEvidenceDesc(e.target.value)} />
                <Button size="sm" disabled={!evidenceFile || submitting} onClick={() => void handleAttachDisputeEvidence()}>
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                  {tr('support.supporthub.ajouter_une_preuve')}
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm flex items-center gap-2"><MessageSquare className="w-4 h-4" /> {tr('app.echanges')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2" data-testid="dispute-thread">
                {visibleComments(disputeDetail.comments, false).length === 0 ? (
                  <p className="text-sm text-muted-foreground">{tr('support.supporthub.aucun_message_pour_le_moment')}</p>
                ) : (
                  visibleComments(disputeDetail.comments, false).map((c) => (
                    <div
                      key={c.id}
                      className={cn(
                        'rounded-lg border p-2 text-sm',
                        c.authorType === 'MEDIATOR' ? 'bg-blue-50 border-blue-200' : 'bg-muted',
                      )}
                    >
                      <p className="text-xs text-muted-foreground mb-1">
                        {c.authorType === 'MEDIATOR' ? tr('support.supporthub.mediateur') : c.authorId === actorId ? tr('support.supporthub.vous') : tr('support.supporthub.contrepartie')}
                        {c.postedAt ? ` · ${formatDateTime(c.postedAt)}` : ''}
                      </p>
                      <p className="whitespace-pre-wrap">{c.content}</p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm flex items-center gap-2"><MessageSquare className="w-4 h-4" /> {tr('livraison.id.notation.commentaire')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={tr('support.supporthub.votre_message')} />
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={!comment.trim() || submitting} onClick={() => void handleComment()}>
                    {tr('user.publier')}
                  </Button>
                  {disputeDetail.claimantId === actorId && (
                    <Button size="sm" variant="destructive" disabled={submitting} onClick={() => void handleWithdraw()}>
                      <Trash2 className="w-4 h-4 mr-1" /> {tr('support.supporthub.retirer_le_litige')}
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
