'use client'

import { useT } from '@/context/I18nContext'
import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, CalendarIcon, DollarSign, Loader2, Package } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import { coreErrorMessage } from '@/services/deliveryLifecycle'
import {
  DEFAULT_ELIGIBILITY, DEFAULT_PRICING, PACKAGE_CODES, dayLabel,
  FreelancerEligibility, FreelancerPricing, PackageCode,
  getEligibility, getPricing, updateEligibility, updatePricing,
} from '@/services/policiesService'
import { PRICING_SOURCE_LABEL } from '@/components/billing/format'
import { PageHeader } from '@/components/ui/layout'

const inputCls = 'w-full p-3 rounded-lg border border-border focus:ring-accent focus:border-accent/40 outline-none text-sm bg-card'

function NumberField({ label, suffix, value, onChange, disabled }: {
  label: string; suffix: string; value: number; onChange: (n: number) => void; disabled?: boolean
}) {
  return (
    <div>
      <Label className="text-sm font-semibold">{label}</Label>
      <div className="relative mt-1.5">
        <input
          type="number" min={0} value={value} disabled={disabled}
          onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
          className={cn(inputCls, 'pr-14 disabled:opacity-50')}
        />
        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">{suffix}</span>
      </div>
    </div>
  )
}

/**
 * Politiques du livreur, conservées par le Core :
 *  - la tarification est portée par une politique du moteur de facturation (base, km, kg, m³, majorations, attente) ;
 *  - l'éligibilité (jours travaillés, colis acceptés, plage de poids) filtre les livreurs proposés au client.
 * Les deux sont enregistrées séparément.
 */
export function PoliciesPanel({ freelancerId }: { freelancerId?: string }) {
  const tr = useT()
  const t = useT()
  const { toast } = useToast()
  const [pricing, setPricing] = useState<FreelancerPricing>(DEFAULT_PRICING)
  const [eligibility, setEligibility] = useState<FreelancerEligibility>(DEFAULT_ELIGIBILITY)
  const [loading, setLoading] = useState(false)
  const [savingPricing, setSavingPricing] = useState(false)
  const [savingEligibility, setSavingEligibility] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!freelancerId) return
    setLoading(true)
    setLoadError(null)
    try {
      const [p, e] = await Promise.all([getPricing(freelancerId), getEligibility(freelancerId)])
      setPricing(p)
      setEligibility(e)
    } catch (err) {
      setLoadError(coreErrorMessage(err, tr('freelancer.policiespanel.impossible_de_charger_les_politiques')))
    } finally {
      setLoading(false)
    }
  }, [freelancerId])

  useEffect(() => { void load() }, [load])

  const savePricing = async () => {
    if (!freelancerId) return
    setSavingPricing(true)
    try {
      setPricing(await updatePricing(freelancerId, pricing))
      toast({ title: tr('freelancer.policiespanel.tarification_enregistree'), description: tr('freelancer.policiespanel.elle_sert_des_maintenant_a') })
    } catch (err) {
      toast({ title: tr('billing.templatespanel.enregistrement_impossible'), description: coreErrorMessage(err), variant: 'destructive' })
    } finally {
      setSavingPricing(false)
    }
  }

  const saveEligibility = async () => {
    if (!freelancerId) return
    const { minWeightKg: min, maxWeightKg: max } = eligibility
    if (min != null && max != null && min > max) {
      toast({ title: tr('freelancer.policiespanel.plage_de_poids_invalide'), description: tr('freelancer.policiespanel.le_poids_minimum_depasse_le'), variant: 'destructive' })
      return
    }
    setSavingEligibility(true)
    try {
      setEligibility(await updateEligibility(freelancerId, eligibility))
      toast({ title: tr('freelancer.policiespanel.disponibilites_enregistrees'), description: tr('freelancer.policiespanel.elles_filtrent_desormais_les_livraisons') })
    } catch (err) {
      toast({ title: tr('billing.templatespanel.enregistrement_impossible'), description: coreErrorMessage(err), variant: 'destructive' })
    } finally {
      setSavingEligibility(false)
    }
  }

  const setSlot = (day: string, patch: Partial<FreelancerEligibility['availability'][number]>) =>
    setEligibility((prev) => ({ ...prev, availability: prev.availability.map((s) => (s.day === day ? { ...s, ...patch } : s)) }))

  const togglePackage = (code: PackageCode, on: boolean) =>
    setEligibility((prev) => ({
      ...prev,
      acceptedPackages: on ? [...new Set([...prev.acceptedPackages, code])] : prev.acceptedPackages.filter((c) => c !== code),
    }))

  const setP = (patch: Partial<FreelancerPricing>) => setPricing((prev) => ({ ...prev, ...patch }))

  if (!freelancerId) {
    return <p className="text-sm text-muted-foreground">{t('freelancer.policiespanel.votre_profil_livreur_n_est')}</p>
  }

  return (
    <div className="w-full space-y-6">
      <PageHeader title={t('freelancer.policiespanel.politiques_freelancer')} description={t('freelancer.policiespanel.tarifs_disponibilites_et_colis_acceptes')} className="mb-2" />

      {loadError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <Button size="sm" variant="outline" onClick={() => void load()}>{t('expedition.routeexpedition.reessayer')}</Button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16 text-muted-foreground gap-2">
          <Loader2 className="w-5 h-5 animate-spin" /><span className="text-sm">{t('freelancer.policiespanel.chargement_des_politiques')}</span>
        </div>
      ) : (
        <>
          {/* Tarification */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><DollarSign className="w-5 h-5 text-accent-strong" />{t('freelancer.policiespanel.tarification_du_service')}</CardTitle>
              {pricing.source && (
                <p className="text-xs text-muted-foreground">{t('freelancer.policiespanel.grille_actuelle')} {PRICING_SOURCE_LABEL[pricing.source] ?? pricing.source}</p>
              )}
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <NumberField label={t('freelancer.policiespanel.frais_de_base_fcfa')} suffix="/course" value={pricing.baseFee} onChange={(n) => setP({ baseFee: n })} />
                <NumberField label={t('freelancer.policiespanel.prix_par_kilometre_fcfa')} suffix="/km" value={pricing.pricePerKm} onChange={(n) => setP({ pricePerKm: n })} />
                <NumberField label={t('freelancer.policiespanel.prix_par_kilo_fcfa')} suffix="/kg" value={pricing.pricePerKg} onChange={(n) => setP({ pricePerKg: n })} />
                <NumberField label={t('freelancer.policiespanel.prix_par_m_fcfa')} suffix="/m³" value={pricing.pricePerM3} onChange={(n) => setP({ pricePerM3: n })} />
                <NumberField label={t('freelancer.policiespanel.majoration_colis_fragile_fcfa')} suffix="fixe" value={pricing.fragileSurcharge} onChange={(n) => setP({ fragileSurcharge: n })} />
                <NumberField label={t('freelancer.policiespanel.majoration_colis_perissable_fcfa')} suffix="fixe" value={pricing.perishableSurcharge} onChange={(n) => setP({ perishableSurcharge: n })} />
              </div>
              <div className="p-4 bg-muted rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-foreground">{t('freelancer.policiespanel.surfacturation_par_minute_d_attente')}</p>
                    <p className="text-xs text-muted-foreground">{t('freelancer.policiespanel.facturee_au_temps_d_attente')}</p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input type="checkbox" checked={pricing.waitFeeEnabled} onChange={(e) => setP({ waitFeeEnabled: e.target.checked, waitFeePerMin: e.target.checked && !pricing.waitFeePerMin ? 50 : pricing.waitFeePerMin })} className="sr-only peer" />
                    <div className="w-11 h-6 bg-muted-foreground/30 rounded-full peer peer-checked:bg-primary after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-card after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5" />
                  </label>
                </div>
                <NumberField label={t('freelancer.policiespanel.tarif_d_attente_fcfa_min')} suffix="/min" value={pricing.waitFeePerMin} disabled={!pricing.waitFeeEnabled} onChange={(n) => setP({ waitFeePerMin: n })} />
              </div>
              <div className="flex justify-end">
                <Button className="bg-primary text-white px-8" onClick={savePricing} disabled={savingPricing}>
                  {savingPricing ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Enregistrement…</> : tr('freelancer.policiespanel.enregistrer_la_tarification')}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Disponibilités */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><CalendarIcon className="w-5 h-5 text-accent-strong" />{t('freelancer.policiespanel.disponibilites_hebdomadaires')}</CardTitle>
              <p className="text-xs text-muted-foreground">
                {t('freelancer.policiespanel.un_jour_decoche_vous_exclut')}
              </p>
            </CardHeader>
            <CardContent className="space-y-3">
              {eligibility.availability.map((d) => (
                <div key={d.day} className="grid grid-cols-1 sm:grid-cols-[140px_1fr_1fr] items-center gap-3 sm:gap-4 p-3 rounded-lg border border-border hover:bg-muted transition-colors">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input type="checkbox" checked={d.active} onChange={(e) => setSlot(d.day, { active: e.target.checked })} className="rounded border-border text-accent-strong focus:ring-accent w-4 h-4" />
                    <span className="text-sm font-semibold text-foreground">{dayLabel(d.day)}</span>
                  </label>
                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">{t('freelancer.policiespanel.debut')}</span>
                    <input type="time" value={d.start} onChange={(e) => setSlot(d.day, { start: e.target.value })} className="p-2 text-sm rounded border border-border outline-none focus:border-accent/40 bg-card" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">{t('freelancer.policiespanel.fin')}</span>
                    <input type="time" value={d.end} onChange={(e) => setSlot(d.day, { end: e.target.value })} className="p-2 text-sm rounded border border-border outline-none focus:border-accent/40 bg-card" />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Colis acceptés */}
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Package className="w-5 h-5 text-accent-strong" />{t('freelancer.policiespanel.colis_acceptes')}</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label className="text-sm font-semibold">{t('freelancer.policiespanel.plage_de_poids_kg_laissez')}</Label>
                <div className="flex items-center gap-4 mt-2">
                  <input type="number" min={0} placeholder={t('freelancer.policiespanel.min')} value={eligibility.minWeightKg ?? ''} onChange={(e) => setEligibility((p) => ({ ...p, minWeightKg: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) }))} className={inputCls} />
                  <span className="text-muted-foreground">{t('freelancer.policiespanel.a_separateur')}</span>
                  <input type="number" min={0} placeholder={t('freelancer.policiespanel.max')} value={eligibility.maxWeightKg ?? ''} onChange={(e) => setEligibility((p) => ({ ...p, maxWeightKg: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) }))} className={inputCls} />
                </div>
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground mb-3">{t('freelancer.policiespanel.types_de_colis_acceptes')}</p>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {PACKAGE_CODES.map((c) => {
                    const checked = eligibility.acceptedPackages.includes(c.code)
                    return (
                      <label key={c.code} className={cn('flex flex-col items-center p-4 rounded-xl border cursor-pointer transition-all text-center', checked ? 'bg-primary/10 border-accent/40' : 'border-border hover:border-accent/40')}>
                        <input type="checkbox" checked={checked} onChange={(e) => togglePackage(c.code, e.target.checked)} className="hidden" />
                        {c.code === 'FRAGILE' || c.code === 'PERISHABLE'
                          ? <AlertTriangle className="w-7 h-7 mb-2 text-muted-foreground" />
                          : <Package className="w-7 h-7 mb-2 text-muted-foreground" />}
                        <span className="text-xs font-bold text-foreground/90">{c.label}</span>
                      </label>
                    )
                  })}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {t('freelancer.policiespanel.aucun_type_coche_vous_acceptez')}
                </p>
              </div>
              <div className="flex justify-end">
                <Button className="bg-primary text-white px-8" onClick={saveEligibility} disabled={savingEligibility}>
                  {savingEligibility ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Enregistrement…</> : tr('freelancer.policiespanel.enregistrer_les_disponibilites')}
                </Button>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
