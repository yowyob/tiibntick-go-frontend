'use client'

import { useT } from '@/context/I18nContext'
import React, { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, Camera, Edit, Globe, KeyRound, Loader2, LogOut, Mail, Phone, Save, Star, Trash2, User as UserIcon, Users, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/context/AuthContext'
import { useI18n } from '@/context/I18nContext'
import { useProfilePhoto } from '@/context/ProfilePhotoContext'
import UserAvatar from '@/components/profile/UserAvatar'
import { LANGUAGE_LABELS } from '@/lib/i18n/config'
import { useToast } from '@/hooks/use-toast'
import { coreErrorMessage } from '@/services/deliveryLifecycle'
import { activeStats, ratingLabel } from '@/lib/auth-mapper'
import { updateMyIdentity } from '@/services/profileService'
import { deleteDeliveryPerson } from '@/services/deliveryPersonService'
import { deleteClient } from '@/services/clientService'
import { appLocale } from '@/lib/formatDate'

/**
 * Profil de l'utilisateur, identique pour le client et le livreur.
 * - identité (prénom, nom, téléphone) : enregistrée dans le Kernel via le Core (`PUT /api/v1/actors/me/identity`) ;
 * - e-mail et mot de passe : gérés par le portail yowauth (lecture seule ici, lien de réinitialisation) ;
 * - note et ancienneté : lues dans le profil Core, jamais inventées.
 */
export function ProfileCard({ role }: { role: 'client' | 'freelancer' }) {
  const tr = useT()
  const t = useT()
  const { language, languages, setLanguage } = useI18n()
  const photo = useProfilePhoto()
  const fileInput = useRef<HTMLInputElement>(null)
  const { user, login, logout, switchAccount, refreshUser } = useAuth()
  const { toast } = useToast()
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [form, setForm] = useState({ firstName: '', lastName: '', phone: '' })

  useEffect(() => {
    if (user && !editing) setForm({ firstName: user.firstName || '', lastName: user.lastName || '', phone: user.phone || '' })
  }, [user, editing])

  if (!user) return null
  const stats = activeStats(user)
  const label = role === 'freelancer' ? 'livreur' : 'client'
  const since = stats.memberSince
    ? new Date(stats.memberSince).toLocaleDateString(appLocale(), { month: 'long', year: 'numeric' })
    : null

  const save = async () => {
    if (!form.firstName.trim() || !form.lastName.trim()) {
      toast({ title: tr('profile.profilecard.champs_obligatoires'), description: tr('profile.profilecard.prenom_et_nom_sont_requis'), variant: 'destructive' })
      return
    }
    setBusy(true)
    try {
      const saved = await updateMyIdentity({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        phoneNumber: form.phone.trim() || undefined,
      })
      // Le Kernel ne renvoie le prénom/nom qu'ici : on les garde dans la session.
      login({
        ...user,
        firstName: saved.firstName || form.firstName.trim(),
        lastName: saved.lastName || form.lastName.trim(),
        phone: saved.phoneNumber || form.phone.trim() || user.phone,
      })
      setEditing(false)
      toast({ title: tr('profile.profilecard.profil_mis_a_jour'), description: tr('profile.profilecard.vos_informations_sont_enregistrees') })
    } catch (e: any) {
      toast({
        title: tr('profile.profilecard.echec_de_la_mise_a'),
        description: e?.response?.data?.error?.message || e?.response?.data?.message || tr('profile.profilecard.le_core_a_refuse_la'),
        variant: 'destructive',
      })
    } finally {
      setBusy(false)
    }
  }

  const onPhotoChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = '' // the same file can be chosen again
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast({ title: t('profile.photo.failed'), description: t('profile.photo.not_an_image'), variant: 'destructive' })
      return
    }
    try {
      await photo.upload(file)
      toast({ title: t('profile.photo.updated') })
    } catch (err: any) {
      // The Kernel decides what is acceptable (size, type, analysis): show its reason.
      toast({
        title: t('profile.photo.failed'),
        description: coreErrorMessage(err, ''),
        variant: 'destructive',
      })
    }
  }

  const onPhotoRemove = async () => {
    try {
      await photo.remove()
      toast({ title: t('profile.photo.removed') })
    } catch (err: any) {
      toast({ title: t('profile.photo.failed'), description: coreErrorMessage(err, ''), variant: 'destructive' })
    }
  }

  const remove = async () => {
    setBusy(true)
    try {
      if (role === 'freelancer' && user.deliveryPersonId) await deleteDeliveryPerson(user.deliveryPersonId)
      else if (role === 'client' && user.clientId) await deleteClient(user.clientId)
      toast({ title: tr('profile.profilecard.profil_supprime'), description: tr('profile.profilecard.votre_profil_a_ete_supprime', { label }) })
      logout()
    } catch (e: any) {
      toast({ title: tr('expedition.user.quoterequeststep.erreur'), description: e?.response?.data?.message || tr('profile.profilecard.suppression_impossible'), variant: 'destructive' })
      setBusy(false)
      setConfirmDelete(false)
    }
  }

  return (
    <div className="w-full space-y-6">
      <Card className="bg-primary text-white border-0 shadow-lg">
        <CardContent className="p-6 flex items-center gap-4">
          <div className="relative shrink-0">
            <button
              type="button" onClick={() => fileInput.current?.click()} disabled={photo.busy}
              aria-label={photo.url ? t('profile.photo.change') : t('profile.photo.add')}
              className="group relative block rounded-full border-4 border-white/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <UserAvatar className="w-20 h-20" />
              <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                {photo.busy ? <Loader2 className="w-6 h-6 animate-spin" /> : <Camera className="w-6 h-6" />}
              </span>
            </button>
            <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={onPhotoChosen} />
          </div>
          <div>
            <h2 className="text-2xl font-bold mb-1">{`${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email}</h2>
            <div className="flex flex-wrap items-center gap-3 text-sm opacity-90">
              <span className="flex items-center gap-1">
                <Star className="w-4 h-4 fill-yellow-300 text-yellow-300" />
                <span className="font-semibold">{ratingLabel(stats)}</span>
              </span>
              {since && <span>{t('profile.profilecard.membre_depuis', { since })}</span>}
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="secondary" disabled={photo.busy} onClick={() => fileInput.current?.click()}>
                <Camera className="w-4 h-4 mr-1.5" />{photo.url ? t('profile.photo.change') : t('profile.photo.add')}
              </Button>
              {photo.url && (
                <Button type="button" size="sm" variant="ghost" className="text-white hover:bg-white/20 hover:text-white" disabled={photo.busy} onClick={onPhotoRemove}>
                  <Trash2 className="w-4 h-4 mr-1.5" />{t('profile.photo.remove')}
                </Button>
              )}
            </div>
            <p className="mt-1 text-xs opacity-80">{t('profile.photo.help')}</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><UserIcon className="w-5 h-5 text-accent-strong" />{t('profile.profilecard.informations_personnelles')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="pc-first">{t('expedition.recipientinfostep.prenom')}</Label>
              <Input id="pc-first" disabled={!editing} value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className="mt-1" />
            </div>
            <div>
              <Label htmlFor="pc-last">{t('expedition.recipientinfostep.nom')}</Label>
              <Input id="pc-last" disabled={!editing} value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className="mt-1" />
            </div>
            <div>
              <Label htmlFor="pc-phone" className="flex items-center gap-1"><Phone className="w-3 h-3" />{t('admin.telephone')}</Label>
              <Input id="pc-phone" disabled={!editing} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mt-1" />
            </div>
            <div>
              <Label htmlFor="pc-mail" className="flex items-center gap-1"><Mail className="w-3 h-3" />{t('profile.profilecard.e_mail')}</Label>
              <Input id="pc-mail" disabled value={user.email || ''} className="mt-1" />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            {t('profile.profilecard.l_e_mail_et_le')}{' '}
            <Link href="/forgot-password" className="text-accent-strong underline inline-flex items-center gap-1">
              <KeyRound className="w-3 h-3" />{t('profile.profilecard.changer_mon_mot_de_passe')}
            </Link>
          </p>
          {editing && (
            <div className="flex gap-3">
              <Button onClick={save} disabled={busy} className="flex-1 bg-primary text-white">
                {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}{t('user.enregistrer')}
              </Button>
              <Button variant="outline" className="flex-1" disabled={busy} onClick={() => setEditing(false)}>
                <X className="w-4 h-4 mr-2" />{t('admin.annuler')}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Globe className="w-5 h-5 text-accent-strong" />{t('language.profile.title')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">{t('language.profile.description')}</p>
          <div role="radiogroup" aria-label={t('language.profile.title')} className="flex flex-wrap gap-2">
            {languages.map((code) => (
              <Button
                key={code} type="button" role="radio" aria-checked={language === code} lang={code}
                variant={language === code ? 'default' : 'outline'}
                className={language === code ? 'bg-primary text-white' : ''}
                onClick={() => {
                  if (code === language) return
                  setLanguage(code)
                  toast({ title: t('language.profile.saved') })
                }}
              >
                {LANGUAGE_LABELS[code]}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t('profile.profilecard.actions_du_compte')}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {!editing && (
            <Button variant="outline" className="w-full justify-start h-12" onClick={() => setEditing(true)}>
              <Edit className="w-5 h-5 mr-3" />{t('profile.profilecard.modifier_mes_informations')}
            </Button>
          )}
          <Button variant="outline" className="w-full justify-start h-12" onClick={() => void refreshUser()}>
            <Loader2 className="w-5 h-5 mr-3" />{t('profile.profilecard.actualiser_depuis_le_core')}
          </Button>
          {user?.via === 'sso' && (
            <Button variant="outline" className="w-full justify-start h-12" onClick={switchAccount}>
              <Users className="w-5 h-5 mr-3" />{t('shell.switch_account')}
            </Button>
          )}
          <Button variant="outline" className="w-full justify-start h-12" onClick={logout}>
            <LogOut className="w-5 h-5 mr-3" />{t('admin.deconnexion')}
          </Button>
          {!confirmDelete ? (
            <Button variant="outline" className="w-full justify-start h-12 border-red-200 text-red-600 hover:bg-red-50" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="w-5 h-5 mr-3" />{t('profile.profilecard.supprimer_mon_profil', { label })}
            </Button>
          ) : (
            <div className="rounded-lg border border-red-200 p-4 space-y-3">
              <p className="flex items-start gap-2 text-sm text-red-700">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                {t('profile.profilecard.votre_profil_sera_supprime_de', { label })}
              </p>
              <div className="flex gap-3">
                <Button variant="outline" className="flex-1" disabled={busy} onClick={() => setConfirmDelete(false)}>{t('profile.profilecard.non')}</Button>
                <Button className="flex-1 bg-red-600 hover:bg-red-700 text-white" disabled={busy} onClick={remove}>
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : tr('profile.profilecard.oui_supprimer')}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
