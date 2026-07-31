import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { formatAnnouncement } from '@/lib/announcement-mapper'

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const announcement = await db.announcement.update({
    where: { id },
    data: { status: 'PUBLISHED' },
  })

  return NextResponse.json(formatAnnouncement(announcement))
}
