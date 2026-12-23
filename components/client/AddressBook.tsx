'use client'

import { useT } from '@/context/I18nContext'
import { useEffect, useState } from 'react'
import { MapPin, Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PageHeader } from '@/components/ui/layout'
import { StreetSearch } from '@/components/send/StreetSearch'

type SavedAddress = { id: string; label: string; street: string; city: string; isDefault: boolean; latitude?: number; longitude?: number }
type Draft = { label: string; street: string; city: string; latitude?: number; longitude?: number }

/**
 * Carnet d'adresses du client (ex-onglet « Adresses » de /go).
 * Aucun endpoint Core pour l'instant : les adresses sont conservées dans ce navigateur, par compte.
 */
export function AddressBook({ userKey }: { userKey: string }) {
  const t = useT()
  const storageKey = `tnt.addresses.${userKey}`
  const [addresses, setAddresses] = useState<SavedAddress[]>([])
  const [loaded, setLoaded] = useState(false)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Draft>({ label: '', street: '', city: '' })

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey)
      setAddresses(raw ? JSON.parse(raw) : [])
    } catch {
      setAddresses([])
    }
    setLoaded(true)
  }, [storageKey])

  useEffect(() => {
    if (loaded) localStorage.setItem(storageKey, JSON.stringify(addresses))
  }, [addresses, loaded, storageKey])

  const add = () => {
    if (!draft.label.trim() || !draft.street.trim()) return
    setAddresses((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        label: draft.label.trim(),
        street: draft.street.trim(),
        city: draft.city.trim(),
        isDefault: prev.length === 0,
        ...(draft.latitude != null && draft.longitude != null ? { latitude: draft.latitude, longitude: draft.longitude } : {}),
      },
    ])
    setDraft({ label: '', street: '', city: '' })
    setOpen(false)
  }

  const remove = (id: string) =>
    setAddresses((prev) => {
      const next = prev.filter((a) => a.id !== id)
      if (next.length && !next.some((a) => a.isDefault)) next[0] = { ...next[0], isDefault: true }
      return next
    })

  return (
    <div className="w-full">
      <PageHeader
        title={t('client.addressbook.mes_adresses')}
        description={t('client.addressbook.vos_adresses_de_retrait_et')}
        actions={<Button onClick={() => setOpen(true)}><Plus /> {t('user.ajouter')}</Button>}
      />

      {addresses.length === 0 ? (
        <Card className="py-16">
          <CardContent className="flex flex-col items-center justify-center text-center">
            <MapPin className="w-12 h-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold text-foreground mb-2">{t('client.addressbook.aucune_adresse_enregistree')}</h3>
            <p className="text-sm text-muted-foreground max-w-md">
              {t('client.addressbook.ajoutez_vos_adresses_frequentes_pour')}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid items-start gap-3 xl:grid-cols-2 2xl:grid-cols-3">
          {addresses.map((a) => (
            <Card key={a.id} className="border border-border hover:shadow-md transition-shadow">
              <CardContent className="p-4 flex items-start gap-4">
                <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center shrink-0">
                  <MapPin className="w-5 h-5 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-semibold text-foreground">{a.label}</span>
                    {a.isDefault && <Badge className="text-[10px]">{t('user.par_defaut')}</Badge>}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {a.street}
                    {a.city ? `, ${a.city}` : ''}
                  </p>
                </div>
                <Button variant="ghost" size="icon" aria-label={t('client.addressbook.supprimer_l_adresse')} onClick={() => remove(a.id)}>
                  <X className="w-4 h-4 text-red-500" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('client.addressbook.ajouter_une_adresse')}</DialogTitle>
            <DialogDescription>{t('client.addressbook.dialog_description')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>{t('client.addressbook.nom_ex_domicile_boutique')}</Label>
              <Input value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>{t('client.addressbook.rue_quartier_lieu_dit')}</Label>
              <StreetSearch
                value={draft.street}
                city={draft.city}
                onType={(street) => setDraft({ ...draft, street, latitude: undefined, longitude: undefined })}
                onPick={(a) => setDraft({ ...draft, street: a.street || draft.street, city: a.city || draft.city, latitude: a.latitude, longitude: a.longitude })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t('expedition.senderinfostep.ville')}</Label>
              <Input value={draft.city} onChange={(e) => setDraft({ ...draft, city: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t('admin.annuler')}
            </Button>
            <Button onClick={add} disabled={!draft.label.trim() || !draft.street.trim()} className="bg-primary text-white">
              {t('user.enregistrer')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
