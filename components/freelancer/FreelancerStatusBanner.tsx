'use client'

import { useT } from '@/context/I18nContext'
import { useEffect, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import apiClient from '@/lib/axios'

/**
 * Un livreur fraîchement créé est INACTIVE avec un KYC en attente (vérifié en réel).
 * Cette bannière l'explique au lieu de laisser une interface complète mais inopérante.
 * Silencieuse si le statut est déjà actif / vérifié, ou si la lecture échoue.
 */
export function FreelancerStatusBanner() {
  const tr = useT()
  const t = useT()
  const [info, setInfo] = useState<{ status?: string; kycStatus?: string } | null>(null)

  useEffect(() => {
    let cancelled = false
    apiClient
      .get('/api/v1/freelancers/me')
      .then((res) => {
        const d = res.data?.data ?? res.data
        if (!cancelled) setInfo({ status: d?.status, kycStatus: d?.kycStatus })
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  if (!info) return null
  const inactive = info.status === 'INACTIVE'
  const kycPending = info.kycStatus === 'PENDING'
  if (!inactive && !kycPending) return null

  return (
    <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
      <AlertTriangle className="w-5 h-5 mt-0.5 shrink-0" />
      <div>
        <p className="font-semibold">{t('freelancer.freelancerstatusbanner.profil_livreur_en_attente_de')}</p>
        <p className="mt-0.5">
          {kycPending
            ? tr('freelancer.freelancerstatusbanner.votre_verification_d_identite_kyc')
            : ''}
          {inactive
            ? tr('freelancer.freelancerstatusbanner.votre_profil_n_est_pas')
            : ''}
        </p>
      </div>
    </div>
  )
}
