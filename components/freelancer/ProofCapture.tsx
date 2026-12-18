'use client'

import { useT } from '@/context/I18nContext'
import { useEffect, useRef, useState } from 'react'
import { Camera, Eraser, PenLine, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { MAX_PROOFS_PER_KIND, PROOF_JPEG_QUALITY, fitWithin, humanSize, proofSlotsFor } from '@/lib/imageProof'
import type { ProofFile } from '@/services/offlineDeliveries'

/** Réduit une photo (canvas) avant de la ranger : l'appareil du livreur peut sortir 12 Mpx. */
async function compress(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file)
    const { width, height } = fitWithin(bitmap.width, bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height)
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', PROOF_JPEG_QUALITY))
    return blob && blob.size < file.size ? blob : file
  } catch {
    return file // format non décodable côté navigateur : on garde l'original
  }
}

function SignaturePad({ onChange }: { onChange: (blob: Blob | null) => void }) {
  const tr = useT()
  const t = useT()
  const ref = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const [empty, setEmpty] = useState(true)

  useEffect(() => {
    const c = ref.current!
    const ctx = c.getContext('2d')!
    ctx.lineWidth = 2.5
    ctx.lineCap = 'round'
    ctx.strokeStyle = '#111827'
  }, [])

  const pos = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * ref.current!.width, y: ((e.clientY - r.top) / r.height) * ref.current!.height }
  }
  const down = (e: React.PointerEvent) => {
    drawing.current = true
    ref.current!.setPointerCapture(e.pointerId)
    const ctx = ref.current!.getContext('2d')!
    const { x, y } = pos(e)
    ctx.beginPath()
    ctx.moveTo(x, y)
  }
  const move = (e: React.PointerEvent) => {
    if (!drawing.current) return
    const ctx = ref.current!.getContext('2d')!
    const { x, y } = pos(e)
    ctx.lineTo(x, y)
    ctx.stroke()
    setEmpty(false)
  }
  const up = () => {
    if (!drawing.current) return
    drawing.current = false
    ref.current!.toBlob((b) => onChange(b), 'image/png')
  }
  const clear = () => {
    const c = ref.current!
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height)
    setEmpty(true)
    onChange(null)
  }

  return (
    <div className="space-y-1">
      <canvas
        ref={ref}
        width={600}
        height={220}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerLeave={up}
        aria-label={t('freelancer.proofcapture.zone_de_signature')}
        className="w-full touch-none rounded-lg border-2 border-dashed border-accent/40 bg-white"
      />
      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1"><PenLine className="h-3 w-3" />{empty ? tr('freelancer.proofcapture.signez_avec_le_doigt') : tr('freelancer.proofcapture.signature_enregistree')}</span>
        <button type="button" onClick={clear} className="flex items-center gap-1 underline"><Eraser className="h-3 w-3" />{t('expedition.signaturestep.effacer')}</button>
      </div>
    </div>
  )
}

interface Props {
  /** Statut visé : décide des preuves proposées (photo au retrait, photo + signature à la remise). */
  status: string
  value: ProofFile[]
  onChange: (next: ProofFile[]) => void
  className?: string
}

/** Photos et signature à joindre à une étape de livraison ; fonctionne sans réseau (rangées localement). */
export function ProofCapture({ status, value, onChange, className }: Props) {
  const t = useT()
  const slots = proofSlotsFor(status)
  const [busy, setBusy] = useState(false)
  const urls = useRef(new Map<Blob, string>())

  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), [])
  if (slots.length === 0) return null

  const urlOf = (b: Blob) => {
    let u = urls.current.get(b)
    if (!u) { u = URL.createObjectURL(b); urls.current.set(b, u) }
    return u
  }

  const addPhoto = async (kind: ProofFile['kind'], files: FileList | null) => {
    if (!files?.length) return
    setBusy(true)
    try {
      const room = MAX_PROOFS_PER_KIND - value.filter((p) => p.kind === kind).length
      const added: ProofFile[] = []
      for (const f of Array.from(files).slice(0, Math.max(room, 0))) {
        added.push({ kind, blob: await compress(f), capturedAtMs: Date.now() })
      }
      onChange([...value, ...added])
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={cn('space-y-3', className)}>
      {slots.map((slot) => {
        const mine = value.filter((p) => p.kind === slot.kind)
        return (
          <div key={slot.kind} className="space-y-1.5">
            <p className="text-xs font-semibold text-foreground">{slot.label} <span className="font-normal text-muted-foreground">{t('freelancer.proofcapture.facultatif')}</span></p>
            {slot.kind === 'SIGNATURE' ? (
              <SignaturePad
                onChange={(blob) =>
                  onChange([...value.filter((p) => p.kind !== 'SIGNATURE'), ...(blob ? [{ kind: 'SIGNATURE' as const, blob, capturedAtMs: Date.now() }] : [])])
                }
              />
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  {mine.map((p, i) => (
                    <div key={i} className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={urlOf(p.blob)} alt={t('freelancer.proofcapture.apercu_de_la_preuve')} className="h-16 w-16 rounded-lg border object-cover" />
                      <button
                        type="button"
                        aria-label={t('freelancer.proofcapture.retirer_la_photo')}
                        onClick={() => onChange(value.filter((x) => x !== p))}
                        className="absolute -right-1.5 -top-1.5 rounded-full bg-red-500 p-1 text-white shadow"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                      <span className="block text-center text-[9px] text-muted-foreground">{humanSize(p.blob.size)}</span>
                    </div>
                  ))}
                  {mine.length < MAX_PROOFS_PER_KIND && (
                    <label className={cn('flex h-16 w-16 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-accent/40 text-accent-strong hover:bg-accent-soft', busy && 'opacity-50')}>
                      <Camera className="h-5 w-5" />
                      <span className="text-[9px]">{t('freelancer.proofcapture.photo')}</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="sr-only"
                        disabled={busy}
                        onChange={(e) => { void addPhoto(slot.kind, e.target.files); e.target.value = '' }}
                      />
                    </label>
                  )}
                </div>
              </>
            )}
          </div>
        )
      })}
      <p className="text-[10px] text-muted-foreground">{t('freelancer.proofcapture.les_preuves_restent_sur_votre')}</p>
    </div>
  )
}
