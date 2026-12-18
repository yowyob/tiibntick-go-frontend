'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, Camera, Loader2, Pause, Play, Truck } from 'lucide-react'
import { useT } from '@/context/I18nContext'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import { coreErrorMessage } from '@/services/deliveryLifecycle'
import {
  type Availability,
  type CourierVehicle,
  TRUNK_UNITS,
  VEHICLE_TYPES,
  addVehiclePhoto,
  getMyAvailability,
  getMyVehicle,
  needsCapacity,
  saveMyVehicle,
  setMyAvailability,
  validateVehicle,
} from '@/services/courierVehicleService'

const MAX_PHOTOS = 4
const toNum = (s: string): number | undefined => {
  const n = Number(s.replace(',', '.'))
  return s.trim() !== '' && Number.isFinite(n) ? n : undefined
}

/** Véhicule du livreur (capacité obligatoire pour le Core) et disponibilité pour recevoir des courses. */
export function VehiclePanel() {
  const t = useT()
  const { toast } = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const [vehicle, setVehicle] = useState<CourierVehicle | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [availability, setAvailability] = useState<Availability | null>(null)
  const [switching, setSwitching] = useState(false)
  const [type, setType] = useState<string>('moto')
  const [plate, setPlate] = useState('')
  const [capacity, setCapacity] = useState('')
  const [length, setLength] = useState('')
  const [width, setWidth] = useState('')
  const [height, setHeight] = useState('')
  const [unit, setUnit] = useState<string>('cm')
  const [errors, setErrors] = useState<string[]>([])

  const fill = useCallback((v: CourierVehicle | null) => {
    setVehicle(v)
    if (!v) return
    setType(v.category || v.vehicleType?.toLowerCase() || 'moto')
    setPlate(v.plateNumber ?? '')
    setCapacity(v.maxCapacityKg != null ? String(v.maxCapacityKg) : '')
    setLength(v.trunkLength != null ? String(v.trunkLength) : '')
    setWidth(v.trunkWidth != null ? String(v.trunkWidth) : '')
    setHeight(v.trunkHeight != null ? String(v.trunkHeight) : '')
    setUnit(v.trunkDimensionUnit || 'cm')
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const [v, a] = await Promise.all([getMyVehicle(), getMyAvailability().catch(() => null)])
        if (cancelled) return
        fill(v)
        setAvailability(a)
      } catch (e) {
        if (!cancelled) toast({ title: t('freelancer.vehiclepanel.load_error'), description: coreErrorMessage(e), variant: 'destructive' })
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fill])

  const toggleAvailability = async () => {
    if (!availability) return
    setSwitching(true)
    try {
      setAvailability(await setMyAvailability(availability === 'AVAILABLE' ? 'PAUSED' : 'AVAILABLE'))
    } catch (e) {
      toast({ title: t('freelancer.vehiclepanel.availability_error'), description: coreErrorMessage(e), variant: 'destructive' })
    } finally {
      setSwitching(false)
    }
  }

  const save = async () => {
    const trunkGiven = [length, width, height].some((s) => s.trim() !== '')
    const input = {
      vehicleType: type,
      plateNumber: plate,
      maxCapacityKg: toNum(capacity) as number,
      trunk: trunkGiven ? { length: toNum(length) as number, width: toNum(width) as number, height: toNum(height) as number, unit: unit as any } : undefined,
    }
    const problems = validateVehicle(input)
    setErrors(problems)
    if (problems.length) return
    setSaving(true)
    try {
      fill(await saveMyVehicle(input as any))
      toast({ title: t('freelancer.vehiclepanel.saved') })
    } catch (e: any) {
      const status = e?.response?.status
      toast({
        title: t('freelancer.vehiclepanel.save_error'),
        description: status === 409 ? t('freelancer.vehiclepanel.plate_taken') : coreErrorMessage(e),
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const onPhoto = async (file?: File) => {
    if (!file) return
    try {
      fill(await addVehiclePhoto(file))
      toast({ title: t('freelancer.vehiclepanel.photo_added') })
    } catch (e) {
      toast({ title: t('freelancer.vehiclepanel.photo_error'), description: coreErrorMessage(e), variant: 'destructive' })
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  if (loading) return <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-accent-strong" /></div>

  const bad = (k: string) => errors.includes(k)
  const photos = vehicle?.photoUrls ?? []

  return (
    <div className="space-y-4">
      <Card className="rounded-xl border border-border shadow-md">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base"><Truck className="w-5 h-5 text-accent-strong" />{t('freelancer.vehiclepanel.availability_title')}</CardTitle>
          <CardDescription>{t('freelancer.vehiclepanel.availability_help')}</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center justify-between gap-3">
          {availability ? (
            <>
              <Badge variant="outline" className={availability === 'AVAILABLE' ? 'bg-green-100 text-green-700 border-green-300' : 'bg-amber-100 text-amber-700 border-amber-300'}>
                {availability === 'AVAILABLE' ? t('freelancer.vehiclepanel.available') : t('freelancer.vehiclepanel.paused')}
              </Badge>
              <Button size="sm" variant="outline" disabled={switching} onClick={toggleAvailability}>
                {switching ? <Loader2 className="w-4 h-4 animate-spin" /> : availability === 'AVAILABLE' ? <><Pause className="w-4 h-4 mr-2" />{t('freelancer.vehiclepanel.pause')}</> : <><Play className="w-4 h-4 mr-2" />{t('freelancer.vehiclepanel.resume')}</>}
              </Button>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">{t('freelancer.vehiclepanel.availability_unknown')}</p>
          )}
        </CardContent>
      </Card>

      <Card className="rounded-xl border border-border shadow-md">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">{t('freelancer.vehiclepanel.title')}</CardTitle>
          <CardDescription>{t('freelancer.vehiclepanel.help')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {needsCapacity(vehicle) && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{t('freelancer.vehiclepanel.capacity_required')}</span>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="veh-type">{t('freelancer.vehiclepanel.type')}</Label>
              <select id="veh-type" value={type} onChange={(e) => setType(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                {VEHICLE_TYPES.map((v) => <option key={v} value={v}>{t(`freelancer.vehiclepanel.type_${v}`)}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="veh-plate">{t('freelancer.vehiclepanel.plate')}</Label>
              <Input id="veh-plate" value={plate} onChange={(e) => setPlate(e.target.value)} placeholder="LT 123 AB" aria-invalid={bad('plateNumber')} />
              {bad('plateNumber') && <p className="text-xs text-red-600">{t('freelancer.vehiclepanel.plate_invalid')}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="veh-cap">{t('freelancer.vehiclepanel.capacity')}</Label>
              <Input id="veh-cap" inputMode="decimal" value={capacity} onChange={(e) => setCapacity(e.target.value)} placeholder="50" aria-invalid={bad('maxCapacityKg')} />
              {bad('maxCapacityKg') && <p className="text-xs text-red-600">{t('freelancer.vehiclepanel.capacity_invalid')}</p>}
            </div>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{t('freelancer.vehiclepanel.trunk')}</legend>
            <p className="text-xs text-muted-foreground">{t('freelancer.vehiclepanel.trunk_help')}</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Input aria-label={t('freelancer.vehiclepanel.trunk_length')} placeholder={t('freelancer.vehiclepanel.trunk_length')} inputMode="decimal" value={length} onChange={(e) => setLength(e.target.value)} />
              <Input aria-label={t('freelancer.vehiclepanel.trunk_width')} placeholder={t('freelancer.vehiclepanel.trunk_width')} inputMode="decimal" value={width} onChange={(e) => setWidth(e.target.value)} />
              <Input aria-label={t('freelancer.vehiclepanel.trunk_height')} placeholder={t('freelancer.vehiclepanel.trunk_height')} inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} />
              <select aria-label={t('freelancer.vehiclepanel.trunk_unit')} value={unit} onChange={(e) => setUnit(e.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2 text-sm">
                {TRUNK_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
            {bad('trunk') && <p className="text-xs text-red-600">{t('freelancer.vehiclepanel.trunk_invalid')}</p>}
          </fieldset>

          <Button onClick={save} disabled={saving} className="bg-primary text-white">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : t('freelancer.vehiclepanel.save')}
          </Button>
        </CardContent>
      </Card>

      {vehicle?.plateNumber && (
        <Card className="rounded-xl border border-border shadow-md">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{t('freelancer.vehiclepanel.photos')}</CardTitle>
            <CardDescription>{t('freelancer.vehiclepanel.photos_help', { max: MAX_PHOTOS })}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-3">
              {photos.map((u) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={u} src={u} alt={t('freelancer.vehiclepanel.photo_alt')} className="h-24 w-24 rounded-lg border border-border object-cover" />
              ))}
            </div>
            {photos.length < MAX_PHOTOS && (
              <>
                <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onPhoto(e.target.files?.[0])} />
                <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}><Camera className="w-4 h-4 mr-2" />{t('freelancer.vehiclepanel.add_photo')}</Button>
              </>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
