'use client'

import React, { useState } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  DocumentTextIcon,
  SparklesIcon,
} from '@heroicons/react/24/outline'
import { Loader2, MessageSquare, Users } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { createAnnouncement, AnnouncementCreationPayload } from '@/services/announcementService'
import { AddressType } from '@/services/packageService'
import { useNotification } from '@/context/NotificationContext'
import { useAuth } from '@/context/AuthContext'
import { Button } from '@/components/ui/button'

interface FinalData {
  senderFirstName: string
  senderLastName: string
  senderPhone: string
  senderEmail: string
  senderCountry: string
  senderRegion: string
  senderCity: string
  senderAddress: string
  latitude?: number
  longitude?: number
  recipientFirstName: string
  recipientLastName: string
  recipientPhone: string
  recipientEmail: string
  recipientCountry: string
  recipientRegion: string
  recipientCity: string
  recipientAddress?: string
  recipientLatitude?: number
  recipientLongitude?: number
  photo: string | null
  designation: string
  description?: string
  weight: string
  length?: string
  width?: string
  height?: string
  isFragile: boolean
  isPerishable: boolean
  transportMethod: string | string[]
  distanceKm: number
  durationMinutes?: number
  signatureUrl: string | null
}

interface QuoteRequestStepProps {
  allData: FinalData
  onBack: () => void
  onPublished: (announcementId: string) => void
}

/**
 * Aspect Freelancer : le client publie un besoin SANS prix.
 * Les livreurs répondent avec une offre (« Je le fais à X FCFA »).
 */
export default function QuoteRequestStep({ allData, onBack, onPublished }: QuoteRequestStepProps) {
  const { user } = useAuth()
  const { showNotification } = useNotification()
  const router = useRouter()
  const [isProcessing, setIsProcessing] = useState(false)
  const [successId, setSuccessId] = useState<string | null>(null)

  const handlePublish = async () => {
    setIsProcessing(true)
    try {
      let clientId = user?.clientId || user?.id
      if (!clientId) {
        clientId = '00000000-0000-0000-0000-000000000000'
      }

      let cleanRecipientPhone = allData.recipientPhone.replace(/\s+/g, '')
      if (!cleanRecipientPhone.startsWith('+')) cleanRecipientPhone = '+237' + cleanRecipientPhone
      const cleanSenderPhone = allData.senderPhone.replace(/\s+/g, '')

      const payload: AnnouncementCreationPayload = {
        clientId,
        title: `Demande de devis — ${allData.designation}`,
        description:
          allData.description ||
          `Besoin de livraison pour ${allData.designation}. Combien cela coûte ?`,
        recipientFirstName: allData.recipientFirstName,
        recipientLastName: allData.recipientLastName,
        recipientPhone: cleanRecipientPhone,
        recipientEmail: allData.recipientEmail,
        shipperFirstName: allData.senderFirstName,
        shipperLastName: allData.senderLastName,
        shipperPhone: cleanSenderPhone,
        shipperEmail: allData.senderEmail,
        amount: null,
        signatureUrl: allData.signatureUrl,
        paymentMethod: 'PENDING_QUOTE',
        transportMethod: Array.isArray(allData.transportMethod)
          ? allData.transportMethod.join(',')
          : allData.transportMethod,
        distance: allData.distanceKm,
        duration: allData.durationMinutes,
        platform: 'FREELANCER',
        pricingMode: 'QUOTE',
        autoPublish: true,
        pickupAddress: {
          street: allData.senderAddress || 'Adresse non précisée',
          city: allData.senderCity,
          district: allData.senderRegion,
          country: allData.senderCountry,
          type: AddressType.PRIMARY,
          latitude: allData.latitude || 0,
          longitude: allData.longitude || 0,
        },
        deliveryAddress: {
          street: allData.recipientAddress || 'Adresse non précisée',
          city: allData.recipientCity,
          district: allData.recipientRegion,
          country: allData.recipientCountry,
          type: AddressType.SECONDARY,
          latitude: allData.recipientLatitude || 0,
          longitude: allData.recipientLongitude || 0,
        },
        packet: {
          designation: allData.designation,
          weight: parseFloat(allData.weight),
          length: parseFloat(allData.length || '0'),
          width: parseFloat(allData.width || '0'),
          height: parseFloat(allData.height || '0'),
          thickness: parseFloat(allData.height || '0'),
          fragile: allData.isFragile,
          isPerishable: allData.isPerishable,
          description: allData.description,
          photoPacket: allData.photo || undefined,
        },
      }

      const response = await createAnnouncement(payload)
      setSuccessId(response.id)
      onPublished(response.id)
      showNotification({
        message: 'Demande de devis publiée ! Les livreurs vont proposer leurs tarifs.',
        type: 'success',
      })
    } catch (err: any) {
      const errorMsg = err.response?.data?.message || err.message || 'Erreur'
      showNotification({ message: 'Erreur: ' + errorMsg, type: 'error' })
    } finally {
      setIsProcessing(false)
    }
  }

  if (successId) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="min-h-[60vh] flex items-center justify-center p-4"
      >
        <div className="max-w-md w-full bg-card rounded-3xl p-8 shadow-xl text-center space-y-4">
          <CheckCircleIcon className="w-20 h-20 text-green-500 mx-auto" />
          <h2 className="text-2xl font-bold text-foreground">Demande publiée</h2>
          <p className="text-muted-foreground text-sm">
            Les livreurs Freelancer vont vous répondre avec un prix. Comparez les offres et
            choisissez (optionnellement après marchandage).
          </p>
          <div className="bg-primary/10 rounded-xl p-3 text-sm">
            <p className="text-muted-foreground">Référence</p>
            <p className="font-mono font-bold text-orange-600 break-all">{successId}</p>
          </div>
          <Button
            className="w-full bg-orange-500 hover:bg-orange-600 text-white"
            onClick={() => router.push('/user')}
          >
            Voir les réponses
          </Button>
        </div>
      </motion.div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-2xl mx-auto space-y-6 p-4"
    >
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-foreground">Demander des devis</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Mode <span className="font-semibold text-orange-600">Freelancer</span> — vous ne fixez
          pas le prix. Les livreurs proposent leurs tarifs.
        </p>
      </div>

      <div className="bg-card rounded-2xl border border-orange-100 p-6 space-y-4 shadow-sm">
        <div className="flex items-start gap-3">
          <SparklesIcon className="w-6 h-6 text-orange-500 shrink-0" />
          <div>
            <p className="font-semibold text-foreground">Asymétrie d&apos;information</p>
            <p className="text-sm text-muted-foreground mt-1">
              Contrairement à TiiBnTick Go (prix fixe), ici la question est :{' '}
              <em>« Combien cela coûte ? »</em> — chaque livreur répond avec son offre.
            </p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3 text-sm">
          <div className="flex items-center gap-2 bg-primary/10 rounded-xl p-3">
            <Users className="w-4 h-4 text-orange-600" />
            <span>Réception d&apos;offres concurrentes</span>
          </div>
          <div className="flex items-center gap-2 bg-primary/10 rounded-xl p-3">
            <MessageSquare className="w-4 h-4 text-orange-600" />
            <span>Marchandage optionnel via chat</span>
          </div>
          <div className="flex items-center gap-2 bg-primary/10 rounded-xl p-3 sm:col-span-2">
            <DocumentTextIcon className="w-4 h-4 text-orange-600" />
            <span>
              Paiement après acceptation d&apos;une offre — colis :{' '}
              <strong>{allData.designation}</strong>
              {allData.distanceKm ? ` · ${allData.distanceKm.toFixed(1)} km` : ''}
            </span>
          </div>
        </div>
      </div>

      <div className="flex gap-3">
        <Button type="button" variant="outline" onClick={onBack} className="flex-1 gap-2">
          <ArrowLeftIcon className="w-4 h-4" />
          Retour
        </Button>
        <Button
          type="button"
          disabled={isProcessing}
          onClick={handlePublish}
          className="flex-1 bg-orange-500 hover:bg-orange-600 text-white"
        >
          {isProcessing ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Publication…
            </>
          ) : (
            'Publier la demande de devis'
          )}
        </Button>
      </div>
    </motion.div>
  )
}
