'use client'

import { useT } from '@/context/I18nContext'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Truck, User as UserIcon, LogOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/context/AuthContext'

/**
 * Affiché à la place d'une page métier quand la session n'a pas d'identifiant de profil
 * (compte Kernel valide, mais ni livreur ni client TiiBnTick dans cet espace).
 * Sans cela, les pages appelleraient le Core avec des ids `undefined`.
 */
export function MissingProfileGate() {
  const tr = useT()
  const t = useT()
  const { user, createProfile, logout } = useAuth()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!user) return null

  const create = async (role: 'client' | 'freelancer') => {
    setBusy(true)
    setError(null)
    try {
      await createProfile(role)
      router.replace(role === 'freelancer' ? '/freelancer' : '/user')
    } catch (err: any) {
      setError(err?.message || tr('connexion.creation_du_profil_impossible'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-background">
      <div className="w-full max-w-md space-y-4 rounded-2xl border-2 border-border bg-card p-8">
        <h1 className="text-xl font-bold text-foreground">{t('auth.missingprofilegate.finaliser_votre_profil')}</h1>
        <p className="text-sm text-muted-foreground">
          {t('auth.missingprofilegate.votre_compte_est_connecte_mais')}
        </p>
        {error && (
          <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm rounded-lg">
            {error}
          </div>
        )}
        <Button
          type="button"
          disabled={busy}
          onClick={() => create('freelancer')}
          className="w-full h-14 rounded-xl bg-primary hover:bg-orange-700 text-white font-semibold justify-start gap-3"
        >
          <Truck className="w-5 h-5" /> {t('connexion.creer_un_profil_livreur_freelance')}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => create('client')}
          className="w-full h-14 rounded-xl font-semibold justify-start gap-3"
        >
          <UserIcon className="w-5 h-5" /> {t('connexion.creer_un_profil_client')}
        </Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={logout} className="w-full">
          <LogOut className="w-4 h-4 mr-2" /> {t('auth.missingprofilegate.se_deconnecter')}
        </Button>
      </div>
    </div>
  )
}
