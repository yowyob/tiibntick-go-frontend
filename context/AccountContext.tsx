'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

import { useAuth } from '@/context/AuthContext'
import { clearAccount, loadAccount, REFUSAL_EVENT, saveAccount, type MyAccount, type Refusal } from '@/lib/account'
import { getMyAccount } from '@/services/accountService'

/**
 * Statut de la personne : sanction, identité vérifiée. Lu au démarrage de session, relu quand le Core refuse une action
 * pour ce motif. Hors ligne ou en panne : le dernier statut connu reste affiché, daté (lecture seule, D-257 Q9).
 */
interface AccountContextType {
  account: MyAccount | null
  /** `true` quand le statut affiché vient du dernier enregistrement et non d'une lecture à l'instant. */
  stale: boolean
  /** Dernier refus du Core reçu (compte ou identité), à expliquer à la personne. */
  refusal: Refusal | null
  dismissRefusal: () => void
  refresh: () => Promise<void>
}

const AccountContext = createContext<AccountContextType>({
  account: null, stale: false, refusal: null, dismissRefusal: () => {}, refresh: async () => {},
})

export function AccountProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const userId = user?.id
  const [account, setAccount] = useState<MyAccount | null>(null)
  const [stale, setStale] = useState(false)
  const [refusal, setRefusal] = useState<Refusal | null>(null)

  const refresh = useCallback(async () => {
    if (!userId) return
    try {
      const fresh = await getMyAccount()
      saveAccount(fresh)
      setAccount(fresh)
      setStale(false)
    } catch {
      const known = loadAccount(userId)
      if (known) {
        setAccount(known)
        setStale(true)
      }
    }
  }, [userId])

  useEffect(() => {
    if (!userId) {
      setAccount(null)
      setStale(false)
      setRefusal(null)
      clearAccount()
      return
    }
    const known = loadAccount(userId)
    if (known) setAccount(known)
    void refresh()
  }, [userId, refresh])

  useEffect(() => {
    const onRefusal = (e: Event) => {
      const r = (e as CustomEvent<Refusal>).detail
      setRefusal(r)
      if (r.kind === 'ACCOUNT') void refresh()
    }
    window.addEventListener(REFUSAL_EVENT, onRefusal)
    return () => window.removeEventListener(REFUSAL_EVENT, onRefusal)
  }, [refresh])

  const value = useMemo(
    () => ({ account, stale, refusal, dismissRefusal: () => setRefusal(null), refresh }),
    [account, stale, refusal, refresh],
  )
  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>
}

export const useAccount = () => useContext(AccountContext)
