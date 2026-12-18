'use client'

import { useCallback, useEffect, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { PaymentStatus, driverPaymentView, getPaymentStatus } from '@/services/deliveryPaymentService'

/**
 * Côté livreur : état de l'encaissement d'une livraison. Le prix est mis en séquestre par le client au choix du livreur
 * et libéré à la remise ; en espèces, le livreur encaisse puis reverse la part de la plateforme (`CashRemitPanel`).
 */
export function DriverPaymentAction({
  deliveryId,
  status,
  tarif,
  paymentMethod,
}: {
  deliveryId: string
  status: string
  tarif?: number | null
  paymentMethod?: string | null
}) {
  const [payment, setPayment] = useState<PaymentStatus | null | undefined>(undefined)

  const load = useCallback(() => {
    getPaymentStatus(deliveryId).then(setPayment).catch(() => setPayment(null))
  }, [deliveryId])
  useEffect(() => { load() }, [load])

  if (payment === undefined) return null
  const view = driverPaymentView({ deliveryStatus: status, tarif, announcementPaymentMethod: paymentMethod, payment })

  return (
    <div className="space-y-1">
      <Badge variant="outline" className="text-[10px]">{view.label}</Badge>
      {view.hint && <p className="text-xs text-muted-foreground">{view.hint}</p>}
    </div>
  )
}
