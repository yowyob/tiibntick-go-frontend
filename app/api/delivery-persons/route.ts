import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()

    if (!body.email || !body.password) {
      return NextResponse.json(
        { message: 'Email et mot de passe requis' },
        { status: 400 }
      )
    }

    const existing = await db.user.findUnique({
      where: { email: body.email },
    })

    if (existing) {
      return NextResponse.json(
        { message: 'Cet email est déjà utilisé' },
        { status: 409 }
      )
    }

    const user = await db.user.create({
      data: {
        email: body.email,
        password: body.password || 'password123',
        firstName: body.firstName || '',
        lastName: body.lastName || '',
        phone: body.phone || '',
        userType: 'LIVREUR',
        nationalId: body.nationalId || null,
      },
    })

    return NextResponse.json(user, { status: 201 })
  } catch (error: any) {
    console.error('Error creating delivery person:', error)
    return NextResponse.json(
      { message: error?.message || 'Erreur lors de la création du compte livreur' },
      { status: 500 }
    )
  }
}
