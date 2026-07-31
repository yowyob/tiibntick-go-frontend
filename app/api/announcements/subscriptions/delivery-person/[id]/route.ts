import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { formatAnnouncement } from '@/lib/announcement-mapper'

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const subscriptions = await db.subscription.findMany({
    where: { deliveryPersonId: id },
    include: { announcement: true },
    orderBy: { createdAt: 'desc' },
  })

  const result = subscriptions.map((s) => ({
    ...formatAnnouncement(s.announcement),
    subscriptionStatus: s.status,
    proposedAmount: s.proposedAmount,
    finalAmount: s.finalAmount,
    subscriptionMessage: s.message,
  }))

  return NextResponse.json(result)
}
