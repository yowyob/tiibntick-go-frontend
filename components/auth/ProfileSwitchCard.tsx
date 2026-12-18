'use client'

import { translate, lazyValue } from '@/lib/i18n/global'
import { useT } from '@/context/I18nContext'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Truck, User as UserIcon, Check, ArrowRightLeft, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/context/AuthContext'
import { isStaffUserType, type ProfileRole } from '@/lib/auth-mapper'

const ROLES: { role: ProfileRole; label: string; hint: string; space: string; Icon: typeof Truck }[] = lazyValue(() => {
  return (
([
  { role: 'freelancer', label: translate('admin.livreur'), hint: translate('auth.profileswitchcard.executer_des_livraisons'), space: '/freelancer', Icon: Truck },
  { role: 'client', label: 'Client', hint: translate('auth.profileswitchcard.demander_des_livraisons'), space: '/user', Icon: UserIcon },
])
  )
})

/**
 * Paramètres du compte : un même compte peut avoir un profil client ET un profil livreur.
 * - profil existant → bascule d'espace ;
 * - profil manquant → proposition de le créer (puis ouverture de l'espace correspondant).
 */
export function ProfileSwitchCard() {
  const tr = useT()
  const t = useT()
  const { user, profiles, switchProfile, createProfile } = useAuth()
  const router = useRouter()
  const [busy, setBusy] = useState<ProfileRole | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (!user || isStaffUserType(user.userType)) return null

  const activeRole: ProfileRole = user.userType === 'LIVREUR' ? 'freelancer' : 'client'

  const go = (role: ProfileRole) => {
    router.push(ROLES.find((r) => r.role === role)!.space)
  }

  const onSwitch = (role: ProfileRole) => {
    setError(null)
    if (switchProfile(role)) go(role)
    else setError(tr('auth.profileswitchcard.impossible_de_changer_de_profil'))
  }

  const onCreate = async (role: ProfileRole) => {
    setBusy(role)
    setError(null)
    try {
      await createProfile(role)
      go(role)
    } catch (err: any) {
      setError(err?.message || tr('connexion.creation_du_profil_impossible'))
    } finally {
      setBusy(null)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{t('auth.profileswitchcard.mes_profils')}</CardTitle>
        <CardDescription>
          {t('auth.profileswitchcard.votre_compte_peut_etre_a')}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {error && (
          <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm rounded-lg">
            {error}
          </div>
        )}
        {ROLES.map(({ role, label, hint, Icon }) => {
          const exists = profiles.includes(role)
          const active = exists && role === activeRole
          return (
            <div
              key={role}
              className={`flex items-center gap-3 rounded-xl border-2 p-4 ${
                active ? 'border-primary bg-primary/10' : 'border-border'
              }`}
            >
              <div
                className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                  active ? 'bg-primary text-white' : 'bg-muted text-muted-foreground'
                }`}
              >
                <Icon className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-foreground">{t('auth.profileswitchcard.profil', { toLowerCase: label.toLowerCase() })}</p>
                <p className="text-xs text-muted-foreground">
                  {exists ? hint : tr('auth.profileswitchcard.pas_encore_cree', { toLowerCase: hint.toLowerCase() })}
                </p>
              </div>
              {active ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                  <Check className="w-4 h-4" /> {t('auth.profileswitchcard.profil_actif')}
                </span>
              ) : exists ? (
                <Button size="sm" variant="outline" onClick={() => onSwitch(role)}>
                  <ArrowRightLeft className="w-4 h-4 mr-1.5" /> {t('auth.profileswitchcard.passer_en', { toLowerCase: label.toLowerCase() })}
                </Button>
              ) : (
                <Button
                  size="sm"
                  disabled={busy !== null}
                  onClick={() => onCreate(role)}
                  className="bg-primary hover:bg-primary/90 text-white"
                >
                  <Plus className="w-4 h-4 mr-1.5" /> {busy === role ? tr('auth.profileswitchcard.creation') : tr('auth.profileswitchcard.creer_mon_profil', { toLowerCase: label.toLowerCase() })}
                </Button>
              )}
            </div>
          )
        })}
      </CardContent>
    </Card>
  )
}
