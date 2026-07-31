import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const ratings = await db.rating.findMany({
    where: { announcementId: id },
    orderBy: { createdAt: 'desc' },
  })

  return NextResponse.json(
    ratings.map((r) => ({
      id: r.id,
      announcementId: r.announcementId,
      role: r.role,
      rating: r.rating,
      comment: r.comment,
      tags: (() => {
        try {
          return JSON.parse(r.tags)
        } catch {
          return []
        }
      })(),
      createdAt: r.createdAt.toISOString(),
    }))
  )
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await request.json()

  const announcement = await db.announcement.findUnique({ where: { id } })
  if (!announcement) {
    return NextResponse.json({ message: 'Announcement not found' }, { status: 404 })
  }

  const ratingValue = Number(body.rating)
  if (!ratingValue || ratingValue < 1 || ratingValue > 5) {
    return NextResponse.json({ message: 'rating must be between 1 and 5' }, { status: 400 })
  }

  const role = body.role === 'livreur' ? 'livreur' : 'client'

  const created = await db.rating.create({
    data: {
      announcementId: id,
      role,
      rating: ratingValue,
      comment: body.comment || '',
      tags: JSON.stringify(body.tags || []),
    },
  })

  // Met à jour la note moyenne du livreur si le client note
  if (role === 'client' && announcement.assignedDeliveryPersonId) {
    const person = await db.user.findUnique({
      where: { id: announcement.assignedDeliveryPersonId },
    })
    if (person) {
      const n = person.totalDeliveries || 0
      const newRating = n === 0 ? ratingValue : (person.rating * n + ratingValue) / (n + 1)
      await db.user.update({
        where: { id: person.id },
        data: {
          rating: Math.round(newRating * 10) / 10,
          totalDeliveries: n + 1,
        },
      })
    }
  }

  return NextResponse.json({
    id: created.id,
    announcementId: created.announcementId,
    role: created.role,
    rating: created.rating,
    comment: created.comment,
    tags: body.tags || [],
    createdAt: created.createdAt.toISOString(),
  })
}
