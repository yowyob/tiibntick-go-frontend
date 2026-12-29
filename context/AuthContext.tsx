"use client"

import { translate } from '@/lib/i18n/global'
import { setCacheScope } from '@/lib/client/query-cache'
import { createContext, useContext, useState, useEffect, useRef, useCallback, ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { refreshSession, ensureBusinessProfile, fetchProfilesInfo } from '@/services/authService'
import { serverLogout } from '@/services/profileService'
import { canLogout } from '@/lib/logoutGuard'
import { lockAllVaults } from '@/lib/offlineRuntime'
import { purgeSnapshots } from '@/lib/offlineSnapshots'
import {
  sessionProfiles,
  applyProfiles,
  withActiveProfile,
  isStaffUserType,
  type AuthSession,
  type ProfileRole,
  type UiUserType,
} from '@/lib/auth-mapper'
import { needsRefresh, refreshWithRetry, AuthHttpError, REFRESH_CHECK_INTERVAL_MS } from '@/lib/session-refresh'

export type User = AuthSession & {
  nationalId?: string
  street?: string
  city?: string
  commercialName?: string
}

interface AuthContextType {
  user: User | null
  loading: boolean
  login: (userData: User) => void
  logout: () => void
  /** Quitte ce compte et rouvre Yowyob One ID sur le choix des comptes (sans fermer la session du portail). */
  switchAccount: () => void
  refreshUser: () => Promise<void>
  refreshAccessToken: () => Promise<string | null>
  /** Profils TiiBnTick du compte (client et/ou livreur). */
  profiles: ProfileRole[]
  /** Passe sur un profil existant. Retourne false s'il n'existe pas. */
  switchProfile: (role: ProfileRole) => boolean
  /** Crée le profil manquant (client ou livreur) puis l'active. Lève une erreur en cas d'échec. */
  createProfile: (role: ProfileRole) => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

/**
 * Fusionne `latest` dans `base` en ignorant null / undefined / ''.
 * Le Core répond 200 avec tous les champs à null pour un profil vide (ex. GET /api/clients/{id}) :
 * un simple spread écraserait prénom, nom, email… de la session.
 */
const USER_KEY = 'user'
const TOKEN_KEY = 'token'
const REFRESH_KEY = 'refreshToken'
/** Dernier profil actif (client | freelancer), pour rouvrir le bon espace à la prochaine connexion. */
export const ACTIVE_PROFILE_KEY = 'tnt.activeProfile'

export function readActiveProfile(): ProfileRole | null {
  if (typeof window === 'undefined') return null
  const v = window.localStorage.getItem(ACTIVE_PROFILE_KEY)
  return v === 'client' || v === 'freelancer' ? v : null
}

function persistUser(userData: User) {
  if (userData.userType === 'LIVREUR') localStorage.setItem(ACTIVE_PROFILE_KEY, 'freelancer')
  else if (userData.userType === 'CLIENT') localStorage.setItem(ACTIVE_PROFILE_KEY, 'client')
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
  // Les copies locales des lectures (missions…) ne survivent pas à la session ; la file d'envoi, elle, reste (par personne).
  void purgeSnapshots()
  // La clé du coffre des preuves quitte la mémoire ; les preuves non envoyées restent, chiffrées, pour cette personne.
  lockAllVaults()
}

/**
 * Sérialise le renouvellement entre onglets : le refreshToken est tourné par le Kernel, deux onglets qui
 * l'utilisent en même temps s'invalideraient mutuellement. Sans Web Locks, on exécute directement.
 */
function withTabLock<T>(fn: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? (navigator as any).locks : undefined
  return locks?.request ? locks.request('tnt-refresh-token', fn) : fn()
}

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null)

  // Le cache des lectures est propre à la personne et à l'espace : tout changement (connexion, déconnexion, changement
  // d'organisation) le vide, jamais de donnée d'une session servie à une autre.
  useEffect(() => {
    setCacheScope(user ? [user.id, user.tenantId, user.organizationId, user.agencyId].join(':') : '')
  }, [user?.id, user?.tenantId, user?.organizationId, user?.agencyId])
  const [loading, setLoading] = useState(true)
  const hasRefreshedProfile = useRef(false)
  const refreshInFlight = useRef<Promise<string | null> | null>(null)
  /** Dernière session connue, lisible depuis les callbacks stables (timers, événements, axios). */
  const userRef = useRef<User | null>(null)
  const router = useRouter()

  useEffect(() => {
    userRef.current = user
  }, [user])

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

  const switchProfile = useCallback(
    (role: ProfileRole): boolean => {
      if (!user) return false
      const next = withActiveProfile(user, role)
      const expected: UiUserType = role === 'freelancer' ? 'LIVREUR' : 'CLIENT'
      if (next.userType !== expected) return false
      setUser(next as User)
      persistUser(next as User)
      return true
    },
    [user],
  )

  const createProfile = useCallback(
    async (role: ProfileRole): Promise<void> => {
      if (!user) throw new Error(translate('context.authcontext.session_expiree_reconnectez_vous'))
      const profile = await ensureBusinessProfile({ role, accessToken: user.token, tenantId: user.tenantId })
      const merged: User = {
        ...user,
        clientId: profile.clientId ?? user.clientId,
        deliveryPersonId: profile.deliveryPersonId ?? user.deliveryPersonId,
        actorId: profile.actorId ?? user.actorId,
      }
      const next = withActiveProfile(merged, role) as User
      setUser(next)
      persistUser(next)
      // Le Core accorde le rôle CLIENT / FREELANCER dans le Kernel à la création du profil : le jeton en cours a été émis
      // avant. On en demande un nouveau (meilleur effort) pour que les permissions du rôle y figurent sans reconnexion.
      const refresh = typeof window !== 'undefined' ? (window as any).__tntRefreshAccessToken : undefined
      if (typeof refresh === 'function') await Promise.resolve(refresh()).catch(() => null)
    },
    [user],
  )

  const doLogout = useCallback(() => {
    // Révocation côté Kernel (meilleur effort) avant d'effacer la session locale. La session locale est effacée tout de suite ;
    // on attend la réponse (au plus 4 s) seulement pour savoir où fermer la session de Yowyob One ID.
    const revocation = serverLogout(user?.token, user?.refreshToken, user?.via)
    const portal = Promise.race([revocation, new Promise<undefined>((r) => setTimeout(() => r(undefined), 4000))])
    setUser(null)
    clearPersisted()
    void portal.then((portalUrl) => {
      if (typeof window !== 'undefined') {
        window.location.href = portalUrl || '/'
      } else {
        router.push('/')
      }
    })
  }, [router, user?.token, user?.refreshToken, user?.via])

  const logout = useCallback(() => {
    // Des preuves non envoyées ? La personne est prévenue et peut attendre le réseau (D-256).
    void canLogout().then((ok) => { if (ok) doLogout() })
  }, [doLogout])

  const switchNow = useCallback(() => {
    if (!user) return
    const revocation = serverLogout(user.token, user.refreshToken, user.via).catch(() => undefined)
    const bounded = Promise.race([revocation, new Promise<void>((r) => setTimeout(r, 3000))])
    setUser(null)
    clearPersisted()
    void bounded.then(() => {
      window.location.href = '/api/auth/sso/start?prompt=login'
    })
  }, [user])

  /**
   * « Changer de compte » : révoque la session de ce compte au Kernel (meilleur effort), efface la session locale, puis
   * renvoie vers Yowyob One ID avec `prompt=login` : le portail redemande la connexion et propose les comptes déjà
   * utilisés sur cet appareil. Contrairement à la déconnexion, la session du portail n'est PAS fermée (c'est ce qui
   * permet de retrouver ses autres comptes). Hors SSO, il n'y a pas de portail : c'est une simple déconnexion.
   */
  const switchAccount = useCallback(() => {
    if (user?.via !== 'sso') {
      logout()
      return
    }
    void canLogout().then((ok) => { if (ok) switchNow() })
  }, [logout, switchNow, user?.via])

  /**
   * Renouvelle le jeton d'accès avec le refreshToken.
   *  - renvoie le nouveau jeton ;
   *  - renvoie null si la session est perdue (pas de refreshToken, ou refus définitif du Kernel) ;
   *  - LÈVE une erreur si le Kernel/le réseau est temporairement indisponible : l'appelant ne doit pas déconnecter.
   */
  const refreshAccessToken = useCallback((): Promise<string | null> => {
    if (refreshInFlight.current) return refreshInFlight.current

    const run = withTabLock(async (): Promise<string | null> => {
      const current = userRef.current

      // Un autre onglet a déjà renouvelé pendant que nous attendions le verrou : on adopte son jeton.
      const storedToken = localStorage.getItem(TOKEN_KEY)
      if (current && storedToken && storedToken !== current.token && !needsRefresh(storedToken)) {
        const adopted: User = { ...current, token: storedToken, refreshToken: localStorage.getItem(REFRESH_KEY) || current.refreshToken }
        userRef.current = adopted
        setUser(adopted)
        return storedToken
      }

      const refreshToken = localStorage.getItem(REFRESH_KEY) || current?.refreshToken
      if (!refreshToken) return null

      const data = await refreshWithRetry(() => refreshSession(refreshToken, current?.via))
      if (data === null) return null // refus définitif
      if (!data.accessToken) throw new AuthHttpError(translate('context.authcontext.reponse_de_renouvellement_sans_jeton'), 502)

      // Pas de session en mémoire : on n'en invente pas (le refresh seul ne dit rien de l'identité).
      const base = userRef.current
      if (base) {
        const next: User = {
          ...base,
          token: data.accessToken,
          refreshToken: data.refreshToken || base.refreshToken || refreshToken,
          expiresInSeconds: data.expiresInSeconds ?? base.expiresInSeconds,
        }
        userRef.current = next
        setUser(next)
        persistUser(next)
      }
      return data.accessToken
    }).finally(() => {
      refreshInFlight.current = null
    })

    refreshInFlight.current = run
    return run
  }, [])

  /** Session perdue (refreshToken refusé) : on nettoie et on renvoie vers la connexion. */
  const expireSession = useCallback(() => {
    userRef.current = null
    setUser(null)
    clearPersisted()
    if (typeof window !== 'undefined' && window.location.pathname !== '/login' && window.location.pathname !== '/') {
      window.location.href = '/login'
    }
  }, [])

  const refreshUser = useCallback(async () => {
    if (!user || isStaffUserType(user.userType)) return

    try {
      // Source de vérité : les profils `/me` du Core (identité, note, ancienneté), jamais les routes legacy.
      const list = await fetchProfilesInfo(user.token)
      if (list.length === 0) return
      const active: ProfileRole = user.userType === 'LIVREUR' ? 'freelancer' : 'client'
      const next = applyProfiles(user, list, active) as User
      setUser(next)
      persistUser(next)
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

  // Comptes existants : les rôles TiiBnTick (CLIENT / FREELANCER) sont accordés par le Core à la création du profil.
  // Un profil créé avant cette fonctionnalité n'a pas le rôle, d'où des « Access denied: permission … is required »
  // sur factures / revenus / portefeuille. La création de profil est idempotente côté Core et (re)donne le rôle :
  // on la rejoue une fois par session navigateur et par profil actif.
  const syncUserId = user?.id
  const syncType = user?.userType
  const syncHasProfile = syncType === 'LIVREUR' ? !!user?.deliveryPersonId : !!user?.clientId
  useEffect(() => {
    const u = userRef.current
    if (loading || !u || !syncHasProfile || (syncType !== 'LIVREUR' && syncType !== 'CLIENT')) return
    const role: ProfileRole = syncType === 'LIVREUR' ? 'freelancer' : 'client'
    const key = `tnt.roleSync.${syncUserId}.${role}`
    try {
      if (sessionStorage.getItem(key)) return
      sessionStorage.setItem(key, '1')
    } catch {
      return
    }
    void ensureBusinessProfile({ role, accessToken: u.token, tenantId: u.tenantId }).catch(() => {
      try {
        sessionStorage.removeItem(key)
      } catch {
        /* ignore */
      }
    })
  }, [loading, syncUserId, syncType, syncHasProfile])

  // Maintien de session : on renouvelle le jeton AVANT son expiration, de façon répétée tant que l'utilisateur
  // reste connecté. Un simple setTimeout ne suffit pas (gelé en onglet inactif ou pendant la veille) : on vérifie
  // toutes les 30 s ET au retour de l'onglet / du réseau. Les pannes transitoires sont réessayées, jamais fatales.
  const hasRefreshToken = !!user?.refreshToken
  useEffect(() => {
    if (!hasRefreshToken) return
    const check = () => {
      const u = userRef.current
      if (!u?.refreshToken) return
      if (!needsRefresh(localStorage.getItem(TOKEN_KEY) || u.token)) return
      refreshAccessToken()
        .then((token) => {
          if (token === null) expireSession()
        })
        .catch(() => {
          /* Kernel/réseau indisponible : la session est conservée, nouvel essai au prochain passage. */
        })
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') check()
    }
    check()
    const timer = window.setInterval(check, REFRESH_CHECK_INTERVAL_MS)
    window.addEventListener('online', check)
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('online', check)
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [hasRefreshToken, refreshAccessToken, expireSession])

  // Synchronisation entre onglets : un renouvellement ou une déconnexion dans un onglet vaut pour tous.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== null && e.key !== TOKEN_KEY && e.key !== USER_KEY && e.key !== REFRESH_KEY) return
      const token = localStorage.getItem(TOKEN_KEY)
      if (!token) {
        if (userRef.current) {
          userRef.current = null
          setUser(null)
        }
        return
      }
      const current = userRef.current
      if (current && current.token === token) return
      try {
        const stored = JSON.parse(localStorage.getItem(USER_KEY) || 'null') as User | null
        const next = stored ? { ...stored, token, refreshToken: localStorage.getItem(REFRESH_KEY) || stored.refreshToken } : current && { ...current, token }
        if (next) {
          userRef.current = next
          setUser(next)
        }
      } catch {
        /* contenu illisible : on garde la session en mémoire */
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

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
      value={{
        user,
        loading,
        login,
        logout,
        switchAccount,
        refreshUser,
        refreshAccessToken,
        profiles: user ? sessionProfiles(user) : [],
        switchProfile,
        createProfile,
      }}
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
      switchAccount: () => {},
      refreshUser: async () => {},
      refreshAccessToken: async () => null,
      profiles: [],
      switchProfile: () => false,
      createProfile: async () => {},
    } as AuthContextType
  }
  return context
}

export default AuthContext
