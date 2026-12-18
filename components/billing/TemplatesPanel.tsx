'use client'

import { translate, lazyValue } from '@/lib/i18n/global'
import { useT } from '@/context/I18nContext'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Calculator, CheckCircle2, Loader2, Pencil, Play, Trash2, WandSparkles } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/hooks/use-toast'
import { coreErrorMessage } from '@/services/deliveryLifecycle'
import {
  BillingPolicy, CustomTemplate, PolicyTemplate, PricePreview, PreviewScenario,
  applyTemplate, changePolicyStatus, deleteCustomTemplate, deletePolicy, listCustomTemplates, listPoliciesOf,
  listTemplates, notApplicableReason, previewTemplate, renameCustomTemplate, saveCustomTemplate,
  PolicyAction,
} from '@/services/billingTemplatesService'
import { PolicyStatusBadge, fmtAmount, fmtDate } from './format'
import { PageHeader } from '@/components/ui/layout'

const PACKAGE_TYPES = ['STANDARD', 'FRAGILE', 'PERISHABLE', 'REFRIGERATED', 'PHARMACEUTICAL', 'OVERSIZED', 'LUXURY', 'DOCUMENTS']
const PRIORITIES = ['STANDARD', 'EXPRESS', 'URGENT', 'PRIORITY']
const ZONES = ['URBAN', 'PERI_URBAN', 'RURAL']

/** Modèles qui ne sont que des ajustements : le Core les applique sur la grille de base par défaut (500 + 50/km + 30/kg, minimum 500). */
const ADJUSTMENT_ONLY: Record<string, string> = lazyValue(() => ({
  'TPL-TIME_SLOTS': translate('billing.templatespanel.ce_modele_ajoute_des_majorations'),
  'TPL-WEATHER_ADAPTIVE': translate('billing.templatespanel.ce_modele_ajoute_des_majorations_2'),
  'TPL-LOYALTY_PROGRESSIVE': translate('billing.templatespanel.ce_modele_applique_des_remises'),
  'TPL-COMMISSION_DELIVERER': translate('billing.templatespanel.ce_modele_fixe_la_commission'),
}))

const selectCls = 'w-full p-2.5 rounded-lg border border-border text-sm bg-card outline-none focus:border-accent/40'
const inputCls = 'w-full p-2.5 rounded-lg border border-border text-sm bg-card outline-none focus:border-accent/40'

/** Paramètres du modèle → valeurs par défaut, surchargées par les saisies. */
function paramsOf(t: PolicyTemplate, overrides: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const p of t.parameters) out[p.key] = overrides[p.key] ?? p.defaultValue
  return out
}

/**
 * Ordre CSS du formulaire de configuration dans la grille du catalogue. Chaque carte a l'ordre 2i ; le formulaire prend
 * 2k+1 pour s'insérer juste après la carte k : la dernière de la rangée en grille à 2 colonnes (`wide`), la carte
 * cliquée elle-même en colonne unique (`narrow`).
 */
export function formOrders(index: number, total: number, columns = 2): { wide: number; narrow: number } {
  const rowEnd = Math.min(index - (index % columns) + columns - 1, total - 1)
  return { wide: rowEnd * 2 + 1, narrow: index * 2 + 1 }
}

/** Valeurs hors bornes du modèle, par clé (le Core refuserait de toute façon, on le dit avant). */
function outOfRange(t: PolicyTemplate, values: Record<string, string>): Record<string, string> {
  const bad: Record<string, string> = {}
  for (const p of t.parameters) {
    const v = Number(values[p.key])
    if (values[p.key] === '' || Number.isNaN(v)) { bad[p.key] = translate('billing.templatespanel.valeur_numerique_requise'); continue }
    if (p.minValue !== undefined && p.minValue !== '' && v < Number(p.minValue)) bad[p.key] = `Minimum ${p.minValue}`
    else if (p.maxValue !== undefined && p.maxValue !== '' && v > Number(p.maxValue)) bad[p.key] = `Maximum ${p.maxValue}`
  }
  return bad
}

/**
 * Modèles tarifaires d'un livreur : choisir un modèle du catalogue, ajuster ses paramètres, simuler le prix avec le
 * moteur qui facture réellement, puis l'appliquer — la politique créée est un BROUILLON à activer explicitement.
 * Les modèles que le Core ne sait pas encore chiffrer (réseau, hub, volume…) sont signalés comme tels.
 */
export function TemplatesPanel({ ownerId }: { ownerId?: string }) {
  const tr = useT()
  const { toast } = useToast()
  const [templates, setTemplates] = useState<PolicyTemplate[]>([])
  const [customs, setCustoms] = useState<CustomTemplate[]>([])
  const [policies, setPolicies] = useState<BillingPolicy[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [selected, setSelected] = useState<PolicyTemplate | null>(null)
  const formRef = useRef<HTMLDivElement>(null)
  const [overrides, setOverrides] = useState<Record<string, string>>({})
  const [scenario, setScenario] = useState<PreviewScenario>({ distanceKm: 5, weightKg: 1, packageType: 'STANDARD', priority: 'STANDARD', deliveryZoneType: 'URBAN' })
  const [preview, setPreview] = useState<PricePreview | null>(null)
  const [blocked, setBlocked] = useState<Record<string, string>>({}) // templateCode → raison du 422
  const [busy, setBusy] = useState<string | null>(null)
  const [policyName, setPolicyName] = useState('')
  const [saveCustom, setSaveCustom] = useState(false)
  const [customName, setCustomName] = useState('')

  const load = useCallback(async () => {
    if (!ownerId) return
    setLoading(true)
    setError(null)
    // Three independent reads: the catalogue is public to any signed-in user and must show even when the
    // personal templates or the policies cannot be read.
    const [t, c, p] = await Promise.allSettled([listTemplates(), listCustomTemplates(ownerId), listPoliciesOf(ownerId)])
    if (t.status === 'fulfilled') setTemplates(t.value)
    if (c.status === 'fulfilled') setCustoms(c.value)
    if (p.status === 'fulfilled') setPolicies(p.value)
    const failed = [
      t.status === 'rejected' ? coreErrorMessage(t.reason, tr('billing.templatespanel.impossible_de_charger_le_catalogue')) : null,
      c.status === 'rejected' ? coreErrorMessage(c.reason, tr('billing.templatespanel.impossible_de_charger_vos_modeles')) : null,
      p.status === 'rejected' ? coreErrorMessage(p.reason, tr('billing.templatespanel.impossible_de_charger_vos_politiques')) : null,
    ].filter(Boolean) as string[]
    setError(failed.length ? failed.join(' · ') : null)
    setLoading(false)
  }, [ownerId])

  useEffect(() => { void load() }, [load])

  // Le formulaire s'affiche juste sous la rangée de la carte cliquée (2 cartes par rangée dès `sm`, 1 sur mobile),
  // pas tout en bas de la liste : chaque carte a l'ordre 2i, le formulaire 2*(fin de rangée)+1.
  const selectedIndex = selected ? templates.findIndex((t) => t.templateCode === selected.templateCode) : -1
  const formOrder = useMemo(() => {
    if (selectedIndex < 0) return undefined
    const o = formOrders(selectedIndex, templates.length)
    return { '--form-order': o.wide, '--form-order-mobile': o.narrow } as React.CSSProperties
  }, [selectedIndex, templates.length])

  // Ramène le formulaire dans la vue quand on clique « Configurer ».
  const selectedCode = selected?.templateCode
  useEffect(() => {
    if (selectedCode) formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [selectedCode])

  const values = useMemo(() => (selected ? paramsOf(selected, overrides) : {}), [selected, overrides])
  const invalid = useMemo(() => (selected ? outOfRange(selected, values) : {}), [selected, values])

  const open = (t: PolicyTemplate, preset?: Record<string, string>) => {
    setSelected(t); setOverrides(preset ?? {}); setPreview(null); setPolicyName(''); setSaveCustom(false); setCustomName('')
  }

  const simulate = async () => {
    if (!selected) return
    if (Object.keys(invalid).length) { toast({ title: tr('billing.templatespanel.parametres_invalides'), description: tr('billing.templatespanel.corrigez_les_champs_signales'), variant: 'destructive' }); return }
    setBusy('preview')
    try {
      setPreview(await previewTemplate(selected.templateCode, values, scenario))
    } catch (e) {
      const why = notApplicableReason(e)
      if (why) { setBlocked((b) => ({ ...b, [selected.templateCode]: why })); setPreview(null) }
      else toast({ title: tr('billing.admindslpanel.simulation_impossible'), description: coreErrorMessage(e), variant: 'destructive' })
    } finally { setBusy(null) }
  }

  const apply = async () => {
    if (!selected || !ownerId) return
    if (Object.keys(invalid).length) { toast({ title: tr('billing.templatespanel.parametres_invalides'), description: tr('billing.templatespanel.corrigez_les_champs_signales'), variant: 'destructive' }); return }
    if (saveCustom && !customName.trim()) { toast({ title: tr('billing.templatespanel.nom_manquant'), description: tr('billing.templatespanel.donnez_un_nom_a_votre'), variant: 'destructive' }); return }
    setBusy('apply')
    try {
      const r = await applyTemplate({
        templateCode: selected.templateCode, ownerActorId: ownerId, policyName: policyName.trim() || undefined,
        customizedParameters: values, saveAsCustomTemplate: saveCustom, customTemplateName: saveCustom ? customName.trim() : undefined,
      })
      toast({ title: tr('billing.templatespanel.politique_creee'), description: `« ${r.policyName || selected.name} » est en brouillon : activez-la pour qu'elle serve au chiffrage.` })
      setSelected(null)
      await load()
    } catch (e) {
      const why = notApplicableReason(e)
      if (why) setBlocked((b) => ({ ...b, [selected.templateCode]: why }))
      toast({ title: why ? tr('billing.templatespanel.modele_non_applicable') : tr('billing.templatespanel.application_impossible'), description: why ?? coreErrorMessage(e), variant: 'destructive' })
    } finally { setBusy(null) }
  }

  const act = async (id: string, action: PolicyAction) => {
    setBusy(id)
    try { await changePolicyStatus(id, action); await load() }
    catch (e) { toast({ title: tr('billing.admindslpanel.action_refusee'), description: coreErrorMessage(e), variant: 'destructive' }) }
    finally { setBusy(null) }
  }

  const removePolicy = async (p: BillingPolicy) => {
    if (typeof window !== 'undefined' && !window.confirm(tr('billing.templatespanel.supprimer_la_politique', { name: p.name }))) return
    setBusy(p.id)
    try { await deletePolicy(p.id); await load() }
    catch (e) { toast({ title: tr('billing.admindslpanel.suppression_refusee'), description: coreErrorMessage(e), variant: 'destructive' }) }
    finally { setBusy(null) }
  }

  const rename = async (c: CustomTemplate) => {
    const name = typeof window !== 'undefined' ? window.prompt(tr('billing.templatespanel.nouveau_nom_du_modele'), c.name) : null
    if (!name?.trim() || !ownerId) return
    try { await renameCustomTemplate(c.id, ownerId, name.trim()); await load() }
    catch (e) { toast({ title: tr('billing.templatespanel.renommage_impossible'), description: coreErrorMessage(e), variant: 'destructive' }) }
  }

  const removeCustom = async (c: CustomTemplate) => {
    if (!ownerId || (typeof window !== 'undefined' && !window.confirm(tr('billing.templatespanel.supprimer_le_modele', { name: c.name })))) return
    try { await deleteCustomTemplate(c.id, ownerId); await load() }
    catch (e) { toast({ title: tr('billing.templatespanel.suppression_impossible'), description: coreErrorMessage(e), variant: 'destructive' }) }
  }

  const saveCurrentAsCustom = async () => {
    if (!selected || !ownerId) return
    const name = typeof window !== 'undefined' ? window.prompt(tr('billing.templatespanel.nom_du_modele_personnel'), selected.name) : null
    if (!name?.trim()) return
    try { await saveCustomTemplate({ ownerActorId: ownerId, name: name.trim(), sourceTemplateCode: selected.templateCode, customizedParameters: values }); toast({ title: tr('billing.templatespanel.modele_enregistre') }); await load() }
    catch (e) { toast({ title: tr('billing.templatespanel.enregistrement_impossible'), description: coreErrorMessage(e), variant: 'destructive' }) }
  }

  if (!ownerId) return <p className="text-sm text-muted-foreground">{tr('billing.templatespanel.connectez_vous_pour_gerer_vos')}</p>

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader title={tr('billing.templatespanel.modeles_tarifaires')} description={tr('billing.templatespanel.partez_d_un_modele_pret')} className="mb-2" />

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 flex items-center justify-between gap-3">
          <span>{error}</span><Button size="sm" variant="outline" onClick={() => void load()}>{tr('expedition.routeexpedition.reessayer')}</Button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16 text-muted-foreground gap-2"><Loader2 className="w-5 h-5 animate-spin" /><span className="text-sm">{tr('billing.admindslpanel.chargement')}</span></div>
      ) : (
        <Tabs defaultValue="catalogue">
          <TabsList>
            <TabsTrigger value="catalogue">{tr('billing.templatespanel.catalogue', { length: templates.length })}</TabsTrigger>
            <TabsTrigger value="mes-modeles">{tr('billing.templatespanel.mes_modeles', { length: customs.length })}</TabsTrigger>
            <TabsTrigger value="politiques">{tr('billing.templatespanel.mes_politiques', { length: policies.length })}</TabsTrigger>
          </TabsList>

          <TabsContent value="catalogue" className="space-y-4">
            {templates.length === 0 && !error && (
              <p className="text-sm rounded border border-amber-200 bg-amber-50 text-amber-800 px-3 py-2">
                {tr('billing.templatespanel.le_catalogue_du_core_est')}
                <Button size="sm" variant="outline" className="ml-3" onClick={() => void load()}>{tr('billing.templatespanel.recharger')}</Button>
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              {templates.map((t, i) => (
                <Card key={t.templateCode} style={{ order: i * 2 }} className={selected?.templateCode === t.templateCode ? 'border-accent/40' : ''}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base flex items-center justify-between gap-2">
                      <span>{t.name}</span>
                      {t.category && <Badge variant="outline" className="text-[10px]">{t.category}</Badge>}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="text-xs text-muted-foreground line-clamp-3">{t.description}</p>
                    {blocked[t.templateCode] && (
                      <p className="text-xs rounded border border-amber-200 bg-amber-50 text-amber-800 px-2 py-1">{blocked[t.templateCode]}</p>
                    )}
                    <Button size="sm" variant="outline" onClick={() => open(t)}><WandSparkles className="w-4 h-4 mr-1.5" />{tr('billing.templatespanel.configurer')}</Button>
                  </CardContent>
                </Card>
              ))}
              {selected && (
                <Card ref={formRef} className="border-accent/40 col-span-full scroll-mt-4 order-[var(--form-order-mobile)] sm:order-[var(--form-order)]" style={formOrder}>
                  <CardHeader><CardTitle className="text-lg">{selected.name} <span className="text-xs font-normal text-muted-foreground">({selected.templateCode})</span></CardTitle></CardHeader>
                  <CardContent className="space-y-5">
                    {ADJUSTMENT_ONLY[selected.templateCode] && (
                      <p className="text-sm rounded border border-blue-200 bg-blue-50 text-blue-800 px-3 py-2">{ADJUSTMENT_ONLY[selected.templateCode]}</p>
                    )}
                    {blocked[selected.templateCode] && (
                      <p className="text-sm rounded border border-amber-200 bg-amber-50 text-amber-800 px-3 py-2">
                        {tr('billing.templatespanel.ce_modele_ne_peut_pas')} {blocked[selected.templateCode]}
                      </p>
                    )}
                    <div className="grid gap-4 sm:grid-cols-2">
                      {selected.parameters.map((p) => (
                        <div key={p.key}>
                          <Label className="text-sm font-semibold">{p.labelFr}{p.unit ? ` (${p.unit})` : ''}</Label>
                          <Input
                            className="mt-1.5" inputMode="decimal" value={values[p.key] ?? ''}
                            onChange={(e) => setOverrides((o) => ({ ...o, [p.key]: e.target.value }))}
                          />
                          <p className={`text-[11px] mt-1 ${invalid[p.key] ? 'text-red-600' : 'text-muted-foreground'}`}>
                            {invalid[p.key] ?? p.helpText ?? (p.minValue || p.maxValue ? tr('billing.templatespanel.entre_et', { value: p.minValue ?? '…', value2: p.maxValue ?? '…' }) : '')}
                          </p>
                        </div>
                      ))}
                      {selected.parameters.length === 0 && <p className="text-sm text-muted-foreground">{tr('billing.templatespanel.ce_modele_n_a_aucun')}</p>}
                    </div>

                    <div className="rounded-xl bg-muted p-4 space-y-3">
                      <p className="text-sm font-semibold flex items-center gap-2"><Calculator className="w-4 h-4 text-accent-strong" />{tr('billing.templatespanel.simuler_un_prix')}</p>
                      <div className="grid gap-3 sm:grid-cols-3">
                        <div><Label className="text-xs">{tr('billing.admindslpanel.distance_km')}</Label><input type="number" min={0} className={inputCls} value={scenario.distanceKm ?? 0} onChange={(e) => setScenario((s) => ({ ...s, distanceKm: Math.max(0, Number(e.target.value) || 0) }))} /></div>
                        <div><Label className="text-xs">{tr('expedition.formulairecolisexpedition.poids_kg')}</Label><input type="number" min={0} className={inputCls} value={scenario.weightKg ?? 0} onChange={(e) => setScenario((s) => ({ ...s, weightKg: Math.max(0, Number(e.target.value) || 0) }))} /></div>
                        <div><Label className="text-xs">{tr('user.type_de_colis')}</Label><select className={selectCls} value={scenario.packageType} onChange={(e) => setScenario((s) => ({ ...s, packageType: e.target.value }))}>{PACKAGE_TYPES.map((p) => <option key={p}>{p}</option>)}</select></div>
                        <div><Label className="text-xs">{tr('billing.admindslpanel.priorite_2')}</Label><select className={selectCls} value={scenario.priority} onChange={(e) => setScenario((s) => ({ ...s, priority: e.target.value }))}>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select></div>
                        <div><Label className="text-xs">{tr('billing.templatespanel.zone')}</Label><select className={selectCls} value={scenario.deliveryZoneType} onChange={(e) => setScenario((s) => ({ ...s, deliveryZoneType: e.target.value }))}>{ZONES.map((p) => <option key={p}>{p}</option>)}</select></div>
                      </div>
                      <Button size="sm" onClick={simulate} disabled={busy === 'preview'}>
                        {busy === 'preview' ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Play className="w-4 h-4 mr-1.5" />}{tr('billing.templatespanel.simuler')}
                      </Button>
                      {preview && (
                        <div className="rounded-lg bg-card border border-border p-3 text-sm space-y-1">
                          <div className="flex justify-between"><span>{tr('billing.admindslpanel.base')}</span><span>{fmtAmount(preview.basePriceXaf)}</span></div>
                          <div className="flex justify-between"><span>{tr('billing.admindslpanel.distance')}</span><span>{fmtAmount(preview.distanceCostXaf)}</span></div>
                          <div className="flex justify-between"><span>{tr('freelancer.poids')}</span><span>{fmtAmount(preview.weightCostXaf)}</span></div>
                          {preview.appliedSurcharges.map((s) => (
                            <div key={s.code} className="flex justify-between text-muted-foreground"><span>{s.labelFr ?? s.code}</span><span>{fmtAmount(s.amountXaf)}</span></div>
                          ))}
                          <div className="flex justify-between font-bold border-t border-border pt-1.5"><span>{tr('billing.templatespanel.total_estime')}</span><span>{fmtAmount(preview.totalPriceXaf)}</span></div>
                          {!preview.aboveMinimumPrice && <p className="text-xs text-amber-700">{tr('billing.templatespanel.prix_releve_au_minimum_de', { value: fmtAmount(preview.minimumPriceXaf) })}</p>}
                        </div>
                      )}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div><Label className="text-sm font-semibold">{tr('billing.templatespanel.nom_de_la_politique_facultatif')}</Label><Input className="mt-1.5" value={policyName} onChange={(e) => setPolicyName(e.target.value)} placeholder={selected.name} /></div>
                      <div className="flex items-end gap-3">
                        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={saveCustom} onChange={(e) => setSaveCustom(e.target.checked)} />{tr('billing.templatespanel.garder_comme_modele_personnel')}</label>
                      </div>
                      {saveCustom && <div className="sm:col-span-2"><Label className="text-sm font-semibold">{tr('billing.templatespanel.nom_du_modele_personnel')}</Label><Input className="mt-1.5" value={customName} onChange={(e) => setCustomName(e.target.value)} /></div>}
                    </div>

                    <div className="flex flex-wrap justify-end gap-2">
                      <Button variant="ghost" onClick={() => setSelected(null)}>{tr('billing.templatespanel.fermer')}</Button>
                      <Button variant="outline" onClick={saveCurrentAsCustom}>{tr('billing.templatespanel.enregistrer_comme_modele')}</Button>
                      <Button className="bg-primary text-white" onClick={apply} disabled={busy === 'apply' || !!blocked[selected.templateCode]}>
                        {busy === 'apply' ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <CheckCircle2 className="w-4 h-4 mr-1.5" />}{tr('billing.templatespanel.appliquer_brouillon')}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>

          </TabsContent>

          <TabsContent value="mes-modeles" className="space-y-3">
            {customs.length === 0 && <p className="text-sm text-muted-foreground">{tr('billing.templatespanel.aucun_modele_personnel_configurez_un')}</p>}
            {customs.map((c) => {
              const source = templates.find((t) => t.templateCode === c.sourceTemplateCode)
              return (
                <Card key={c.id}>
                  <CardContent className="py-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-sm">{c.name}</p>
                      <p className="text-xs text-muted-foreground">{tr('billing.templatespanel.base_sur')} {source?.name ?? c.sourceTemplateCode ?? '—'} {tr('billing.templatespanel.parametre_s_mis_a_jour', { length: Object.keys(c.customizedParameters).length, value: fmtDate(c.updatedAt) })}</p>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" disabled={!source} onClick={() => source && open(source, c.customizedParameters)}>{tr('billing.templatespanel.utiliser')}</Button>
                      <Button size="icon" variant="ghost" aria-label={tr('billing.templatespanel.renommer')} onClick={() => rename(c)}><Pencil className="w-4 h-4" /></Button>
                      <Button size="icon" variant="ghost" aria-label={tr('user.supprimer')} onClick={() => removeCustom(c)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </TabsContent>

          <TabsContent value="politiques" className="space-y-3">
            {policies.length === 0 && <p className="text-sm text-muted-foreground">{tr('billing.templatespanel.aucune_politique_appliquez_un_modele')}</p>}
            {policies.map((p) => (
              <Card key={p.id}>
                <CardContent className="py-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-sm flex items-center gap-2">{p.name} <PolicyStatusBadge status={p.status} /></p>
                    <p className="text-xs text-muted-foreground">{p.templateCode ? tr('billing.templatespanel.modele', { templateCode: p.templateCode }) : ''}{tr('billing.templatespanel.creee_le', { value: fmtDate(p.createdAt) })}</p>
                  </div>
                  <div className="flex gap-2">
                    {p.status !== 'ACTIVE' && p.status !== 'ARCHIVED' && <Button size="sm" disabled={busy === p.id} onClick={() => act(p.id, 'activate')}>{tr('billing.templatespanel.activer')}</Button>}
                    {p.status === 'ACTIVE' && <Button size="sm" variant="outline" disabled={busy === p.id} onClick={() => act(p.id, 'deactivate')}>{tr('billing.templatespanel.desactiver')}</Button>}
                    {p.status !== 'ARCHIVED' && <Button size="sm" variant="outline" disabled={busy === p.id} onClick={() => act(p.id, 'archive')}>{tr('billing.templatespanel.archiver')}</Button>}
                    <Button size="icon" variant="ghost" aria-label={tr('user.supprimer')} disabled={busy === p.id} onClick={() => removePolicy(p)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </TabsContent>
        </Tabs>
      )}
    </div>
  )
}
