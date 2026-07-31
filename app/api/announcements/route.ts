import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { formatAnnouncement } from '@/lib/announcement-mapper'

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const platform = searchParams.get('platform') // GO | FREELANCER | null = all

  const where: any = { status: 'PUBLISHED' }
  if (platform === 'GO' || platform === 'FREELANCER') {
    where.platform = platform
  }

  const announcements = await db.announcement.findMany({
    where,
    orderBy: { createdAt: 'desc' },
  })

  return NextResponse.json(announcements.map((a) => formatAnnouncement(a)))
}

export async function POST(request: NextRequest) {
  const body = await request.json()

  const platform = body.platform === 'FREELANCER' ? 'FREELANCER' : 'GO'
  const pricingMode =
    body.pricingMode === 'QUOTE' || platform === 'FREELANCER' ? 'QUOTE' : 'FIXED'

  // Go = prix fixe obligatoire ; Freelancer = montant null jusqu'à acceptation d'offre
  const amount =
    pricingMode === 'QUOTE'
      ? body.amount != null && body.amount > 0
        ? body.amount
        : null
      : body.amount || 0

  const announcement = await db.announcement.create({
    data: {
      clientId: body.clientId,
      title: body.title,
      description: body.description || '',
      status: body.autoPublish !== false ? 'PUBLISHED' : 'DRAFT',
      platform,
      pricingMode,
      amount,
      recipientFirstName: body.recipientFirstName || '',
      recipientLastName: body.recipientLastName || '',
      recipientEmail: body.recipientEmail || '',
      recipientPhone: body.recipientPhone || '',
      shipperFirstName: body.shipperFirstName || '',
      shipperLastName: body.shipperLastName || '',
      shipperEmail: body.shipperEmail || '',
      shipperPhone: body.shipperPhone || '',
      pickupAddress: body.pickupAddress ? JSON.stringify(body.pickupAddress) : '{}',
      deliveryAddress: body.deliveryAddress ? JSON.stringify(body.deliveryAddress) : '{}',
      packet: body.packet ? JSON.stringify(body.packet) : '{}',
      distance: body.distance,
      duration: body.duration,
      transportMethod: body.transportMethod || 'driving',
      paymentMethod: body.paymentMethod || 'CASH',
      deliveryStatus: 'PENDING',
    },
  })

  return NextResponse.json(formatAnnouncement(announcement))
}
