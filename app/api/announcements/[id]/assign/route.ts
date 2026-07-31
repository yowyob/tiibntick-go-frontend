import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { formatAnnouncement } from '@/lib/announcement-mapper'

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await request.json()
  const { deliveryPersonId, finalAmount } = body

  if (!deliveryPersonId) {
    return NextResponse.json({ message: 'deliveryPersonId required' }, { status: 400 })
  }

  const announcement = await db.announcement.findUnique({ where: { id } })
  if (!announcement) {
    return NextResponse.json({ message: 'Announcement not found' }, { status: 404 })
  }

  const subscription = await db.subscription.findUnique({
    where: {
      announcementId_deliveryPersonId: {
        announcementId: id,
        deliveryPersonId,
      },
    },
  })

  const isQuote = announcement.pricingMode === 'QUOTE' || announcement.platform === 'FREELANCER'

  // Prix final : finalAmount explicite > offre livreur > montant déjà sur l'annonce (Go)
  let agreedAmount: number | null = null
  if (isQuote) {
    agreedAmount =
      finalAmount != null
        ? Number(finalAmount)
        : subscription?.finalAmount != null
          ? subscription.finalAmount
          : subscription?.proposedAmount != null
            ? subscription.proposedAmount
            : null
    if (agreedAmount == null || agreedAmount <= 0) {
      return NextResponse.json(
        { message: 'Cannot assign without an agreed price for Freelancer announcements' },
        { status: 400 }
      )
    }
  } else {
    agreedAmount = announcement.amount ?? 0
  }

  // Accepter la souscription choisie, rejeter les autres
  await db.subscription.upsert({
    where: {
      announcementId_deliveryPersonId: {
        announcementId: id,
        deliveryPersonId,
      },
    },
    update: {
      status: 'ACCEPTED',
      finalAmount: agreedAmount,
    },
    create: {
      announcementId: id,
      deliveryPersonId,
      status: 'ACCEPTED',
      finalAmount: agreedAmount,
      proposedAmount: isQuote ? agreedAmount : null,
    },
  })

  await db.subscription.updateMany({
    where: {
      announcementId: id,
      deliveryPersonId: { not: deliveryPersonId },
      status: { in: ['PENDING', 'NEGOTIATING'] },
    },
    data: { status: 'REJECTED' },
  })

  const updated = await db.announcement.update({
    where: { id },
    data: {
      status: 'ASSIGNED',
      assignedDeliveryPersonId: deliveryPersonId,
      amount: agreedAmount,
      deliveryStatus: 'PENDING',
    },
  })

  const assignedPerson = await db.user.findUnique({
    where: { id: deliveryPersonId },
    select: { firstName: true, lastName: true, email: true, phone: true },
  })

  return NextResponse.json(formatAnnouncement(updated, assignedPerson))
}
