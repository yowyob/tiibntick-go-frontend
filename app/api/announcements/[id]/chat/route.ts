import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const messages = await db.chatMessage.findMany({
    where: { announcementId: id },
    include: {
      sender: {
        select: { id: true, firstName: true, lastName: true, userType: true },
      },
    },
    orderBy: { createdAt: 'asc' },
  })

  return NextResponse.json(
    messages.map((m) => ({
      id: m.id,
      announcementId: m.announcementId,
      senderId: m.senderId,
      content: m.content,
      createdAt: m.createdAt.toISOString(),
      sender: {
        id: m.sender.id,
        firstName: m.sender.firstName,
        lastName: m.sender.lastName,
        userType: m.sender.userType,
      },
    }))
  )
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await request.json()

  if (!body.senderId || !body.content?.trim()) {
    return NextResponse.json({ message: 'senderId and content required' }, { status: 400 })
  }

  const announcement = await db.announcement.findUnique({ where: { id } })
  if (!announcement) {
    return NextResponse.json({ message: 'Announcement not found' }, { status: 404 })
  }

  // Marquer la souscription en négociation si livreur
  if (body.deliveryPersonId) {
    await db.subscription.updateMany({
      where: {
        announcementId: id,
        deliveryPersonId: body.deliveryPersonId,
        status: 'PENDING',
      },
      data: { status: 'NEGOTIATING' },
    })
  }

  const created = await db.chatMessage.create({
    data: {
      announcementId: id,
      senderId: body.senderId,
      content: body.content.trim(),
    },
    include: {
      sender: {
        select: { id: true, firstName: true, lastName: true, userType: true },
      },
    },
  })

  return NextResponse.json({
    id: created.id,
    announcementId: created.announcementId,
    senderId: created.senderId,
    content: created.content,
    createdAt: created.createdAt.toISOString(),
    sender: created.sender,
  })
}
