"use client"

import React, { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import { Loader2 } from 'lucide-react'
import { homePathFor } from '@/lib/auth-mapper'
import { MissingProfileGate } from '@/components/auth/MissingProfileGate'

export const withAuth = (Component: React.ComponentType, allowedRoles?: string[]) => {
  return function ProtectedRoute(props: any) {
    const { user, loading } = useAuth()
    const router = useRouter()

    useEffect(() => {
      if (loading) return

      if (!user) {
        router.replace('/login')
        return
      }

      if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.userType)) {
        router.replace(homePathFor(user.userType))
      }
    }, [user, loading, router])

    if (loading) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50">
          <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
        </div>
      )
    }

    if (!user) return null

    if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.userType)) {
      return null
    }

    // Compte sans profil métier : on propose d'en créer un plutôt que d'appeler le Core avec des ids vides.
    const missingProfile =
      (user.userType === 'LIVREUR' && !user.deliveryPersonId) ||
      (user.userType === 'CLIENT' && !user.clientId)
    if (missingProfile) return <MissingProfileGate />

    return <Component {...props} />
  }
}
