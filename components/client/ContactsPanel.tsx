'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Contact, Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'

import { Avatar } from '@/components/console/parts'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { EmptyState, Notice, PageHeader } from '@/components/ui/layout'
import { Tag } from '@/components/ui/status'
import { ErrorState, SkeletonCards } from '@/components/ui/states'
import { EASE } from '@/components/motion/primitives'
import { useT } from '@/context/I18nContext'
import { errorText } from '@/lib/client/errors'
import { createContact, deleteContact, listContacts } from '@/services/contactsService'

type Saved = { id: string; lastName: string; firstName: string; phone: string; email: string }
const BLANK = { lastName: '', firstName: '', phone: '', email: '' }

/** Carnet de destinataires fréquents : lecture, ajout et suppression confirmée. */
export function ContactsPanel({ userId }: { userId?: string }) {
  const t = useT()
  const [contacts, setContacts] = useState<Saved[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState(BLANK)
  const [touched, setTouched] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<unknown>(null)
  const [toDelete, setToDelete] = useState<Saved | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    if (!userId) return
    setLoading(true)
    try {
      const list = await listContacts(userId)
      setContacts(list.map((c) => ({ id: c.id, firstName: c.firstName, lastName: c.lastName, phone: c.phone || '', email: c.email || '' })))
      setError(null)
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }, [userId])
  useEffect(() => { void load() }, [load])

  const missing = (k: keyof typeof BLANK) => touched && !form[k].trim()
  const close = () => { setAdding(false); setForm(BLANK); setTouched(false); setSaveError(null) }

  const submit = async () => {
    setTouched(true)
    if (!userId || Object.values(form).some((v) => !v.trim())) return
    setSaving(true)
    setSaveError(null)
    try {
      const c = await createContact({ userId, firstName: form.firstName.trim(), lastName: form.lastName.trim(), email: form.email.trim(), phone: form.phone.trim() })
      setContacts((prev) => [...prev, { id: c.id, firstName: c.firstName, lastName: c.lastName, phone: c.phone || '', email: c.email || '' }])
      close()
      toast.success(t('user.contact_ajoute_avec_succes'))
    } catch (err) {
      setSaveError(err)
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!toDelete) return
    setDeleting(true)
    try {
      await deleteContact(toDelete.id)
      setContacts((prev) => prev.filter((c) => c.id !== toDelete.id))
      toast.success(t('user.contact_supprime'))
      setToDelete(null)
    } catch (err) {
      toast.error(`${t('user.impossible_de_supprimer_le_contact')} — ${errorText(err)}`)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="w-full">
      <PageHeader
        title={t('user.contacts')}
        description={t('user.gerez_vos_destinataires_frequents')}
        actions={<Button onClick={() => setAdding(true)}><Plus />{t('user.ajouter')}</Button>}
      />
      {error && contacts.length === 0 ? (
        <ErrorState error={error} onRetry={load} retrying={loading} />
      ) : loading && contacts.length === 0 ? (
        <SkeletonCards count={3} />
      ) : contacts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-panel">
          <EmptyState icon={<Contact size={20} />} title={t('user.aucun_contact_enregistre')} action={<Button onClick={() => setAdding(true)}><Plus />{t('user.ajouter_un_contact')}</Button>}>
            {t('user.ajoutez_vos_destinataires_frequents_pour')}
          </EmptyState>
        </div>
      ) : (
        <ul className="grid items-start gap-2.5 xl:grid-cols-2 2xl:grid-cols-3">
          <AnimatePresence initial={false}>
            {contacts.map((c, i) => (
              <motion.li
                key={c.id}
                layout
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: 24, transition: { duration: 0.2 } }}
                transition={{ duration: 0.35, delay: Math.min(i, 8) * 0.04, ease: EASE }}
                className="flex items-center gap-4 rounded-xl border border-line bg-panel p-4 transition-colors hover:border-accent/40"
              >
                <Avatar first={c.firstName} last={c.lastName} className="size-11" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 font-medium text-ink">{c.firstName} {c.lastName}{i === 0 && <Tag tone="info">{t('user.par_defaut')}</Tag>}</p>
                  <p className="truncate text-[13px] text-mute">{c.email}</p>
                  <p className="text-[13px] text-mute tnum">{c.phone}</p>
                </div>
                <Button size="icon" variant="ghost" aria-label={`${t('user.supprimer')} ${c.firstName} ${c.lastName}`} className="text-faint hover:bg-bad/10 hover:text-bad" onClick={() => setToDelete(c)}>
                  <Trash2 />
                </Button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}

      <Dialog open={adding} onOpenChange={(o) => { if (!o) close() }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-serif text-[24px] font-normal">{t('user.ajouter_un_contact')}</DialogTitle>
            <DialogDescription>{t('user.enregistrez_un_destinataire_frequent')}</DialogDescription>
          </DialogHeader>
          <form className="space-y-4 py-1" onSubmit={(e) => { e.preventDefault(); void submit() }} noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('expedition.recipientinfostep.nom')} required error={missing('lastName') ? t('user.veuillez_remplir_tous_les_champs') : undefined}>
                <Input placeholder={t('user.ex_dupont')} value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} autoFocus />
              </Field>
              <Field label={t('expedition.recipientinfostep.prenom')} required error={missing('firstName') ? t('user.veuillez_remplir_tous_les_champs') : undefined}>
                <Input placeholder={t('user.ex_jean')} value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
              </Field>
            </div>
            <Field label={t('admin.email')} required error={missing('email') ? t('user.veuillez_remplir_tous_les_champs') : undefined}>
              <Input type="email" placeholder={t('user.ex_jean_dupont_email_com')} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
            <Field label={t('expedition.paymentstepexpedition.numero_de_telephone')} required error={missing('phone') ? t('user.veuillez_remplir_tous_les_champs') : undefined}>
              <Input type="tel" placeholder={t('user.ex_237_6xx_xxx_xxx')} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
            {saveError != null && <Notice tone="bad" title={t('user.impossible_d_ajouter_le_contact')}>{errorText(saveError)}</Notice>}
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={close} disabled={saving}>{t('admin.annuler')}</Button>
              <Button type="submit" loading={saving}>{t('user.enregistrer')}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!toDelete} onOpenChange={(o) => { if (!o && !deleting) setToDelete(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('user.delete_contact_title', { name: `${toDelete?.firstName ?? ''} ${toDelete?.lastName ?? ''}`.trim() })}</AlertDialogTitle>
            <AlertDialogDescription>{t('user.delete_contact_text')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>{t('admin.annuler')}</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); void remove() }} disabled={deleting} className="bg-bad text-white hover:bg-bad/90">{t('user.supprimer_definitivement')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
