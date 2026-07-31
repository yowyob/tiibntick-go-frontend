"use client"

import React, { createContext, useContext, useState, useEffect, useRef, useCallback, ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { getClientById } from '@/services/clientService'
import { getDeliveryPerson } from '@/services/deliveryPersonService'
import { refreshSession } from '@/services/authService'
import type { AuthSession, UiUserType } from '@/lib/auth-mapper'

export type User = AuthSession & {
  rating?: number
  totalDeliveries?: number
  nationalId?: string
  password?: string
  memberSince?: string
  street?: string
  city?: string
  commercialName?: string
}

interface AuthContextType {
  user: User | null
  loading: boolean
  login: (userData: User) => void
  logout: () => void
  refreshUser: () => Promise<void>
  refreshAccessToken: () => Promise<string | null>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

const USER_KEY = 'user'
const TOKEN_KEY = 'token'
const REFRESH_KEY = 'refreshToken'

function persistUser(userData: User) {
  localStorage.setItem(TOKEN_KEY, userData.token)
  localStorage.setItem(USER_KEY, JSON.stringify(userData))
  if (userData.refreshToken) {
    localStorage.setItem(REFRESH_KEY, userData.refreshToken)
  } else {
    localStorage.removeItem(REFRESH_KEY)
  }
}

function clearPersisted() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
  localStorage.removeItem(REFRESH_KEY)
}

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const hasRefreshedProfile = useRef(false)
  const refreshInFlight = useRef<Promise<string | null> | null>(null)
  const router = useRouter()

  useEffect(() => {
    const storedUser = localStorage.getItem(USER_KEY)
    const token = localStorage.getItem(TOKEN_KEY)
    const refreshToken = localStorage.getItem(REFRESH_KEY)

    if (storedUser && token) {
      try {
        const parsedUser = JSON.parse(storedUser) as User
        if (refreshToken && !parsedUser.refreshToken) {
          parsedUser.refreshToken = refreshToken
        }
        if (!parsedUser.token) parsedUser.token = token
        setUser(parsedUser)
      } catch (e) {
        console.error('Failed to parse stored user', e)
        clearPersisted()
      }
    }
    setLoading(false)
  }, [])

  const login = useCallback((userData: User) => {
    setUser(userData)
    persistUser(userData)
    hasRefreshedProfile.current = false
  }, [])

  const logout = useCallback(() => {
    setUser(null)
    clearPersisted()
    if (typeof window !== 'undefined') {
      window.location.href = '/'
    } else {
      router.push('/')
    }
  }, [router])

  const refreshAccessToken = useCallback(async (): Promise<string | null> => {
    if (refreshInFlight.current) return refreshInFlight.current

    const run = (async () => {
      const refreshToken =
        (typeof window !== 'undefined' && localStorage.getItem(REFRESH_KEY)) ||
        user?.refreshToken
      if (!refreshToken) return null

      try {
        const data = await refreshSession(refreshToken)
        if (!data?.accessToken) return null

        setUser((prev) => {
          if (!prev) {
            const minimal: User = {
              token: data.accessToken,
              refreshToken: data.refreshToken || refreshToken,
              id: '',
              firstName: '',
              lastName: '',
              email: '',
              phone: '',
              userType: 'CLIENT',
              isActive: true,
              expiresInSeconds: data.expiresInSeconds,
            }
            persistUser(minimal)
            return minimal
          }
          const next: User = {
            ...prev,
            token: data.accessToken,
            refreshToken: data.refreshToken || prev.refreshToken || refreshToken,
            expiresInSeconds: data.expiresInSeconds ?? prev.expiresInSeconds,
          }
          persistUser(next)
          return next
        })
        return data.accessToken
      } catch {
        return null
      } finally {
        refreshInFlight.current = null
      }
    })()

    refreshInFlight.current = run
    return run
  }, [user?.refreshToken])

  const refreshUser = useCallback(async () => {
    if (!user || (!user.clientId && !user.id && !user.deliveryPersonId)) return

    try {
      let latestData: any
      if (user.userType === 'LIVREUR' && user.deliveryPersonId) {
        latestData = await getDeliveryPerson(user.deliveryPersonId)
      } else if (user.userType === 'CLIENT') {
        const targetId = user.clientId || user.id
        latestData = await getClientById(targetId)
      }

      if (latestData) {
        const updatedUser: User = {
          ...user,
          ...latestData,
          id: user.id,
          deliveryPersonId:
            user.userType === 'LIVREUR'
              ? latestData.id || user.deliveryPersonId
              : user.deliveryPersonId,
          clientId:
            user.userType === 'CLIENT' ? latestData.id || user.clientId : user.clientId,
          token: user.token,
          refreshToken: user.refreshToken,
          tenantId: user.tenantId,
          actorId: user.actorId,
          organizationId: user.organizationId,
          authorities: user.authorities,
          userType: user.userType as UiUserType,
        }
        setUser(updatedUser)
        persistUser(updatedUser)
      }
    } catch {
      console.warn('Could not refresh user profile from API, using session data')
    }
  }, [user])

  useEffect(() => {
    if (user && !loading && !hasRefreshedProfile.current) {
      hasRefreshedProfile.current = true
      void refreshUser()
    }
  }, [user, loading, refreshUser])

  // Expose token refresh for axios interceptor
  useEffect(() => {
    if (typeof window === 'undefined') return
    ;(window as any).__tntRefreshAccessToken = refreshAccessToken
    ;(window as any).__tntLogout = logout
    return () => {
      delete (window as any).__tntRefreshAccessToken
      delete (window as any).__tntLogout
    }
  }, [refreshAccessToken, logout])

  return (
    <AuthContext.Provider
      value={{ user, loading, login, logout, refreshUser, refreshAccessToken }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (context === undefined) {
    return {
      user: null,
      loading: false,
      login: () => {},
      logout: () => {},
      refreshUser: async () => {},
      refreshAccessToken: async () => null,
    } as AuthContextType
  }
  return context
}

export default AuthContext
