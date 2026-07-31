import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await request.json()
  const { deliveryPersonId, proposedAmount, message } = body

  if (!deliveryPersonId) {
    return NextResponse.json({ message: 'deliveryPersonId required' }, { status: 400 })
  }

  const announcement = await db.announcement.findUnique({ where: { id } })
  if (!announcement) {
    return NextResponse.json({ message: 'Announcement not found' }, { status: 404 })
  }
  if (announcement.status !== 'PUBLISHED') {
    return NextResponse.json({ message: 'Announcement is not open for subscriptions' }, { status: 400 })
  }

  const isQuote = announcement.pricingMode === 'QUOTE' || announcement.platform === 'FREELANCER'

  // Freelancer / QUOTE : le livreur doit proposer un montant
  if (isQuote) {
    const amount = Number(proposedAmount)
    if (!amount || amount <= 0) {
      return NextResponse.json(
        { message: 'proposedAmount is required for Freelancer / QUOTE announcements' },
        { status: 400 }
      )
    }
  }

  const existing = await db.subscription.findUnique({
    where: {
      announcementId_deliveryPersonId: {
        announcementId: id,
        deliveryPersonId,
      },
    },
  })

  if (existing) {
    // Mise à jour de l'offre (contre-proposition)
    const updated = await db.subscription.update({
      where: { id: existing.id },
      data: {
        proposedAmount: isQuote ? Number(proposedAmount) : null,
        message: message ?? existing.message,
        status: isQuote ? 'PENDING' : existing.status,
      },
    })
    return NextResponse.json({
      success: true,
      message: isQuote ? 'Offer updated' : 'Already subscribed',
      subscriptionId: updated.id,
      proposedAmount: updated.proposedAmount,
    })
  }

  const created = await db.subscription.create({
    data: {
      announcementId: id,
      deliveryPersonId,
      status: 'PENDING',
      proposedAmount: isQuote ? Number(proposedAmount) : null,
      message: message || '',
    },
  })

  return NextResponse.json({
    success: true,
    message: isQuote ? 'Offer submitted' : 'Subscribed successfully',
    subscriptionId: created.id,
    proposedAmount: created.proposedAmount,
  })
}
