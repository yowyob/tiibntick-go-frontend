'use client'

import { ImagePlus, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { CheckRow, Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useT } from '@/context/I18nContext'
import { VEHICLES, type ParcelDraft, type Vehicle } from '@/lib/send/model'
import { compressPhoto, PhotoError } from '@/lib/send/photo'
import type { FieldErrors } from '@/lib/send/payload'
import { cn } from '@/lib/utils'

export function ParcelForm({ value, onChange, errors }: { value: ParcelDraft; onChange: (p: ParcelDraft) => void; errors: FieldErrors }) {
  const tr = useT()
  const set = (patch: Partial<ParcelDraft>) => onChange({ ...value, ...patch })
  const err = (k: string) => (errors[`parcel.${k}`] ? tr(`send.errors.${errors[`parcel.${k}`]}`) : undefined)
  const file = useRef<HTMLInputElement>(null)
  const [photoError, setPhotoError] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function pick(f?: File) {
    if (!f) return
    setBusy(true)
    setPhotoError(undefined)
    try {
      set({ photo: await compressPhoto(f) })
    } catch (e) {
      setPhotoError(tr(`send.photo.${e instanceof PhotoError ? e.code : 'unreadable'}`))
    } finally {
      setBusy(false)
      if (file.current) file.current.value = ''
    }
  }
  const toggle = (v: Vehicle) => set({ vehicles: value.vehicles.includes(v) ? value.vehicles.filter((x) => x !== v) : [...value.vehicles, v] })

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={tr('send.parcel.designation')} required error={err('designation')} className="sm:col-span-2" hint={tr('send.parcel.designation_hint')}>
          <Input value={value.designation} onChange={(e) => set({ designation: e.target.value })} maxLength={120} />
        </Field>
        <Field label={tr('send.parcel.description')} className="sm:col-span-2">
          <Textarea value={value.description} onChange={(e) => set({ description: e.target.value })} rows={2} maxLength={500} />
        </Field>
        <Field label={tr('send.parcel.weight')} required error={err('weightKg')}>
          <Input inputMode="decimal" value={value.weightKg} onChange={(e) => set({ weightKg: e.target.value })} placeholder="2,5" />
        </Field>
        <Field label={tr('send.parcel.declared_value')} error={err('declaredValue')} hint={tr('send.parcel.declared_value_hint')}>
          <Input inputMode="decimal" value={value.declaredValue} onChange={(e) => set({ declaredValue: e.target.value })} placeholder="50000" />
        </Field>
        <div className="grid grid-cols-3 gap-2 sm:col-span-1">
          <Field label={tr('send.parcel.length')} error={err('lengthCm')}>
            <Input inputMode="decimal" value={value.lengthCm} onChange={(e) => set({ lengthCm: e.target.value })} />
          </Field>
          <Field label={tr('send.parcel.width')} error={err('widthCm')}>
            <Input inputMode="decimal" value={value.widthCm} onChange={(e) => set({ widthCm: e.target.value })} />
          </Field>
          <Field label={tr('send.parcel.height')} error={err('heightCm')}>
            <Input inputMode="decimal" value={value.heightCm} onChange={(e) => set({ heightCm: e.target.value })} />
          </Field>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <CheckRow checked={value.fragile} onChange={(fragile) => set({ fragile })} hint={tr('send.parcel.fragile_hint')}>{tr('send.parcel.fragile')}</CheckRow>
        <CheckRow checked={value.perishable} onChange={(perishable) => set({ perishable })} hint={tr('send.parcel.perishable_hint')}>{tr('send.parcel.perishable')}</CheckRow>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-[13px] font-medium text-ink">{tr('send.parcel.vehicle')}</legend>
        <p className="text-[12.5px] text-mute">{tr('send.parcel.vehicle_hint')}</p>
        <div className="flex flex-wrap gap-2">
          {VEHICLES.map((v) => {
            const on = value.vehicles.includes(v)
            return (
              <button
                key={v}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(v)}
                className={cn('rounded-lg border px-3 py-1.5 text-[13.5px] transition-colors', on ? 'border-accent bg-accent-soft font-medium text-ink' : 'border-line bg-panel text-mute hover:bg-sunken hover:text-ink')}
              >
                {tr(`send.vehicle.${v}`)}
              </button>
            )
          })}
        </div>
      </fieldset>

      <div className="space-y-2">
        <p className="text-[13px] font-medium text-ink">{tr('send.photo.label')}</p>
        <div className="flex items-center gap-3">
          {value.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value.photo} alt={tr('send.photo.alt')} className="size-20 rounded-lg border border-line object-cover" />
          ) : (
            <div className="flex size-20 items-center justify-center rounded-lg border border-dashed border-line bg-sunken text-faint"><ImagePlus size={20} aria-hidden /></div>
          )}
          <div className="flex flex-col items-start gap-1.5">
            <input ref={file} type="file" accept="image/*" capture="environment" className="sr-only" id="parcel-photo" onChange={(e) => pick(e.target.files?.[0])} />
            <Button type="button" variant="outline" size="sm" loading={busy} onClick={() => file.current?.click()}>
              {!busy && <ImagePlus />}
              {value.photo ? tr('send.photo.change') : tr('send.photo.add')}
            </Button>
            {value.photo && (
              <Button type="button" variant="ghost" size="sm" onClick={() => set({ photo: null })}>
                <Trash2 />
                {tr('send.photo.remove')}
              </Button>
            )}
          </div>
        </div>
        {photoError && <p role="alert" className="text-[12.5px] text-bad">{photoError}</p>}
        <p className="text-[12.5px] text-mute">{tr('send.photo.hint')}</p>
      </div>
    </div>
  )
}
