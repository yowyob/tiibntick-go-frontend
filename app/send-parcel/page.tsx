import type { Metadata } from 'next'
import { Suspense } from 'react'

import { SendParcelWizard } from '@/components/send/SendParcelWizard'

export const metadata: Metadata = { title: 'Envoyer un colis' }

/** Parcours unique « Envoyer un colis » : `?mode=go` ou `?mode=freelancer` présélectionne le mode d'envoi. */
export default function ExpeditionPage() {
  return (
    <Suspense fallback={null}>
      <SendParcelWizard />
    </Suspense>
  )
}
