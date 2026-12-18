'use client'

import { Eraser } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { useT } from '@/context/I18nContext'

/** Signature du bordereau (facultative) : on signe au doigt ou à la souris, la valeur remonte en data URL PNG. */
export function SignaturePad({ value, onChange }: { value: string | null; onChange: (dataUrl: string | null) => void }) {
  const tr = useT()
  const canvas = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const [inked, setInked] = useState(!!value)

  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, c.width, c.height)
    if (value) {
      const img = new Image()
      img.onload = () => ctx.drawImage(img, 0, 0, c.width, c.height)
      img.src = value
    }
    // on ne redessine que pour une valeur venue de l'extérieur (reprise de brouillon, effacement)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value === null])

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvas.current!
    const r = c.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height }
  }
  const start = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    canvas.current!.setPointerCapture(e.pointerId)
    drawing.current = true
    const p = point(e)
    ctx.strokeStyle = '#14130f'
    ctx.lineWidth = 2.5
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(p.x, p.y)
  }
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    const p = point(e)
    ctx.lineTo(p.x, p.y)
    ctx.stroke()
    setInked(true)
  }
  const end = () => {
    if (!drawing.current) return
    drawing.current = false
    onChange(canvas.current!.toDataURL('image/png'))
  }
  const clear = () => {
    const c = canvas.current
    c?.getContext('2d')?.clearRect(0, 0, c.width, c.height)
    setInked(false)
    onChange(null)
  }

  return (
    <div className="space-y-2">
      <div className="relative overflow-hidden rounded-lg border border-line bg-panel">
        <canvas
          ref={canvas}
          width={640}
          height={200}
          aria-label={tr('send.signature.canvas')}
          className="block h-36 w-full cursor-crosshair touch-none"
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
        />
        {!inked && <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-[13px] text-faint">{tr('send.signature.placeholder')}</p>}
      </div>
      <div className="flex justify-end">
        <Button type="button" variant="ghost" size="sm" onClick={clear} disabled={!inked}>
          <Eraser />
          {tr('send.signature.clear')}
        </Button>
      </div>
    </div>
  )
}
