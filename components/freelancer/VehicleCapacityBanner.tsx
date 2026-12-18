'use client'

import { useEffect, useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import { useT } from '@/context/I18nContext'
import { Button } from '@/components/ui/button'
import { getMyVehicle, needsCapacity } from '@/services/courierVehicleService'

/**
 * Sans véhicule déclaré avec sa capacité, le Core ne propose pas le livreur aux courses : on le lui dit et on
 * l'amène au formulaire. Rien n'est affiché tant que l'état du véhicule n'est pas connu.
 */
export function VehicleCapacityBanner({ onFix }: { onFix: () => void }) {
  const t = useT()
  const [missing, setMissing] = useState(false)
  useEffect(() => {
    let cancelled = false
    getMyVehicle()
      .then((v) => { if (!cancelled) setMissing(needsCapacity(v)) })
      .catch(() => { if (!cancelled) setMissing(false) })
    return () => { cancelled = true }
  }, [])
  if (!missing) return null
  return (
    <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm">
      <TriangleAlert className="h-5 w-5 shrink-0 text-amber-600" />
      <p className="flex-1 min-w-[12rem]">{t('freelancer.capacitybanner.message')}</p>
      <Button size="sm" onClick={onFix} className="bg-primary hover:bg-primary/90 text-white">{t('freelancer.capacitybanner.action')}</Button>
    </div>
  )
}
