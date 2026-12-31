'use client'

import { translate, lazyValue } from '@/lib/i18n/global'
import { useT } from '@/context/I18nContext'
import { useCallback, useEffect, useState } from 'react'
import { Image as ImageIcon, Loader2 } from 'lucide-react'
import { evidenceSignedUrl, listDeliveryProofs, type DeliveryProof } from '@/services/syncService'
import { appLocale } from '@/lib/formatDate'

const KIND_LABEL: Record<string, string> = lazyValue(() => ({
  PICKUP_PHOTO: 'Photo au retrait',
  DELIVERY_PHOTO: translate('freelancer.deliveryproofsgallery.photo_a_la_remise'),
  SIGNATURE: 'Signature',
  OTHER: 'Autre preuve',
}))

export const proofKindLabel = (kind: string) => KIND_LABEL[kind] ?? kind

type Loaded = DeliveryProof & { url?: string }

/** Preuves d'une livraison (photos, signature) visibles par le livreur et par l'expéditeur. */
export function DeliveryProofsGallery({ deliveryId, className }: { deliveryId: string; className?: string }) {
  const tr = useT()
  const t = useT()
  const [proofs, setProofs] = useState<Loaded[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const list = await listDeliveryProofs(deliveryId)
      // Lien temporaire par fichier : l'identifiant seul n'est pas affichable dans un navigateur.
      const withUrls = await Promise.all(
        list.map(async (p) => {
          try { return { ...p, url: await evidenceSignedUrl(p.fileId) } } catch { return { ...p } }
        }),
      )
      setProofs(withUrls)
      setError(null)
    } catch (e: any) {
      setError(e?.response?.status === 403 ? tr('freelancer.deliveryproofsgallery.acces_refuse_aux_preuves_de') : tr('freelancer.deliveryproofsgallery.preuves_indisponibles'))
    }
  }, [deliveryId])

  useEffect(() => { void load() }, [load])

  if (error) return <p className="text-xs text-muted-foreground">{error}</p>
  if (proofs === null) return <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />{t('freelancer.deliveryproofsgallery.chargement_des_preuves')}</div>
  if (proofs.length === 0) return <p className="text-xs text-muted-foreground" data-testid="no-proofs">{t('freelancer.deliveryproofsgallery.aucune_preuve_enregistree_pour_cette')}</p>

  return (
    <div className={className} data-testid="proofs-gallery">
      <div className="flex flex-wrap gap-3">
        {proofs.map((p) => (
          <figure key={p.id} className="w-24 text-center">
            {p.url ? (
              <a href={p.url} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt={proofKindLabel(p.kind)} className="h-24 w-24 rounded-lg border bg-white object-cover" />
              </a>
            ) : (
              <div className="flex h-24 w-24 items-center justify-center rounded-lg border bg-muted"><ImageIcon className="h-6 w-6 text-muted-foreground" /></div>
            )}
            <figcaption className="mt-1 text-[10px] leading-tight text-muted-foreground">
              {proofKindLabel(p.kind)}
              <br />
              {new Date(p.capturedAt).toLocaleString(appLocale(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  )
}
