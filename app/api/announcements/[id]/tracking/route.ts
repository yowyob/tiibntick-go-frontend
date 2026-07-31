import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { formatAnnouncement, parseJsonField } from '@/lib/announcement-mapper'

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const announcement = await db.announcement.findUnique({ where: { id } })
  if (!announcement) {
    return NextResponse.json({ message: 'Announcement not found' }, { status: 404 })
  }

  let livreur: any = {
    id: '',
    prenom: '',
    nom: '',
    telephone: '',
    rating: undefined,
  }

  if (announcement.assignedDeliveryPersonId) {
    const person = await db.user.findUnique({
      where: { id: announcement.assignedDeliveryPersonId },
    })
    if (person) {
      livreur = {
        id: person.id,
        prenom: person.firstName,
        nom: person.lastName,
        telephone: person.phone,
        rating: person.rating,
      }
    }
  }

  const pickup = parseJsonField(announcement.pickupAddress) as any
  const delivery = parseJsonField(announcement.deliveryAddress) as any
  const packet = parseJsonField(announcement.packet) as any

  return NextResponse.json({
    id: announcement.id,
    status: announcement.deliveryStatus || 'PENDING',
    platform: announcement.platform,
    pricingMode: announcement.pricingMode,
    amount: announcement.amount,
    estimatedArrival: announcement.duration
      ? `${Math.round(announcement.duration)} min`
      : undefined,
    distance: announcement.distance != null ? `${announcement.distance.toFixed(1)} km` : undefined,
    createdAt: announcement.createdAt.toISOString(),
    colis: {
      designation: packet?.designation || announcement.title,
      poids: packet?.weight != null ? String(packet.weight) : undefined,
      dimensions:
        packet?.length || packet?.width || packet?.height
          ? `${packet.length || 0}×${packet.width || 0}×${packet.height || 0}`
          : undefined,
      photoPacket: packet?.photoPacket,
    },
    livreur,
    from: {
      label: [pickup?.street, pickup?.district, pickup?.city].filter(Boolean).join(', ') || 'Retrait',
      lat: pickup?.latitude,
      lng: pickup?.longitude,
    },
    to: {
      label: [delivery?.street, delivery?.district, delivery?.city].filter(Boolean).join(', ') || 'Livraison',
      lat: delivery?.latitude,
      lng: delivery?.longitude,
    },
    announcement: formatAnnouncement(announcement, livreur.id ? {
      firstName: livreur.prenom,
      lastName: livreur.nom,
      email: undefined,
      phone: livreur.telephone,
    } : undefined),
  })
}
