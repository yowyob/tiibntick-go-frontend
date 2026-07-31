import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { formatSubscription } from '@/lib/announcement-mapper'

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const subscriptions = await db.subscription.findMany({
    where: { announcementId: id },
    include: {
      deliveryPerson: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
          rating: true,
          totalDeliveries: true,
        },
      },
    },
    // Meilleurs candidats en premier : note puis nb livraisons
    orderBy: [{ deliveryPerson: { rating: 'desc' } }, { createdAt: 'asc' }],
  })

  // Pour QUOTE : tri secondaire par prix proposé croissant
  const announcement = await db.announcement.findUnique({ where: { id } })
  let result = subscriptions.map(formatSubscription)

  if (announcement?.pricingMode === 'QUOTE' || announcement?.platform === 'FREELANCER') {
    result = result.sort((a, b) => {
      const pa = a.proposedAmount ?? Number.POSITIVE_INFINITY
      const pb = b.proposedAmount ?? Number.POSITIVE_INFINITY
      if (pa !== pb) return pa - pb
      return (b.rating ?? 0) - (a.rating ?? 0)
    })
  }

  return NextResponse.json(result)
}
