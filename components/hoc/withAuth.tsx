"use client"

import React, { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import { Loader2 } from 'lucide-react'

export const withAuth = (Component: React.ComponentType, allowedRoles?: string[]) => {
  return function ProtectedRoute(props: any) {
    const { user, loading } = useAuth()
    const router = useRouter()

    useEffect(() => {
      if (loading) return

      if (!user) {
        router.replace('/connexion')
        return
      }

      if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.userType)) {
        const fallback =
          user.userType === 'ADMIN'
            ? '/admin'
            : user.userType === 'LIVREUR'
              ? '/freelancer'
              : '/user'
        router.replace(fallback)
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

    return <Component {...props} />
  }
}
