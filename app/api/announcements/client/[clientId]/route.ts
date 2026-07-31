import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { formatAnnouncement } from '@/lib/announcement-mapper'

export async function GET(request: NextRequest, { params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params

  const announcements = await db.announcement.findMany({
    where: { clientId },
    orderBy: { createdAt: 'desc' },
  })

  const result = await Promise.all(
    announcements.map(async (a) => {
      let assignedPerson: any = null
      if (a.assignedDeliveryPersonId) {
        assignedPerson = await db.user.findUnique({
          where: { id: a.assignedDeliveryPersonId },
          select: { firstName: true, lastName: true, email: true, phone: true },
        })
      }
      return formatAnnouncement(a, assignedPerson)
    })
  )

  return NextResponse.json(result)
}
