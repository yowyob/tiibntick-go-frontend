'use client'

import { Map as MapIcon, Pencil, Phone } from 'lucide-react'
import dynamic from 'next/dynamic'
import { useEffect, useState, type ReactNode } from 'react'

import { Avatar, Metrics, ModeTag, RouteLine, formatAmount, isQuoteAnnouncement, placeLabel } from '@/components/console/parts'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { DescriptionList, Notice } from '@/components/ui/layout'
import { Tag } from '@/components/ui/status'
import { useT } from '@/context/I18nContext'
import { errorText } from '@/lib/client/errors'
import { useAnnouncementPoints } from '@/lib/resolvePlaces'

const MapView = dynamic(() => import('@/components/MapView'), {
  ssr: false,
  loading: () => <div className="skeleton h-full w-full" aria-hidden />,
})

export type EditableFields = { amount?: number; packet: { designation?: string; description?: string } }

/**
 * Détails d'une annonce, côté client comme côté livreur. Le client peut la modifier : les saisies restent en place si
 * l'enregistrement échoue, et l'erreur s'affiche dans la fenêtre.
 */
export function AnnouncementDetails({ announcement: a, open, onOpenChange, route, onSave, footer }: {
  announcement: any | null
  open: boolean
  onOpenChange: (open: boolean) => void
  route?: any
  /** Présent = modifiable. Rejette en cas d'échec. */
  onSave?: (fields: EditableFields) => Promise<void>
  footer?: ReactNode
}) {
  const t = useT()
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [designation, setDesignation] = useState('')
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')

  useEffect(() => {
    if (!open) { setEditing(false); setError(null) }
  }, [open])
  useEffect(() => {
    setDesignation(a?.packet?.designation ?? '')
    setDescription(a?.packet?.description ?? '')
    setAmount(a?.amount != null ? String(a.amount) : '')
    setError(null)
  }, [a?.id, editing])

  const points = useAnnouncementPoints(a, open)

  if (!a) return null
  const quote = isQuoteAnnouncement(a)
  const p = a.packet ?? {}
  const { pickup, delivery } = points
  const hasMap = !!pickup && !!delivery
  const amountNumber = Number(amount)
  const amountInvalid = editing && amount !== '' && (!Number.isFinite(amountNumber) || amountNumber <= 0)

  const save = async () => {
    if (!onSave || amountInvalid) return
    setSaving(true)
    setError(null)
    try {
      await onSave({ amount: amount === '' ? undefined : amountNumber, packet: { designation: designation.trim() || undefined, description: description.trim() || undefined } })
      setEditing(false)
    } catch (err) {
      setError(err)
    } finally {
      setSaving(false)
    }
  }

  const dimensions = p.length != null && p.width != null ? t('user.x_x_cm', { length: p.length, width: p.width, thickness: p.thickness ?? p.height ?? '?' }) : null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader className="border-b border-hair pb-4 pr-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <DialogTitle className="font-serif text-[26px] font-normal leading-tight">{a.title || t('user.details_de_l_annonce')}</DialogTitle>
              <DialogDescription className="mt-1 break-all font-mono text-[11px]">{a.id}</DialogDescription>
            </div>
            <div className="flex items-center gap-2">
              <ModeTag quote={quote} />
              {onSave && !editing && a.status !== 'ASSIGNED' && (
                <Button size="sm" variant="outline" onClick={() => setEditing(true)}><Pencil />{t('billing.admindslpanel.modifier')}</Button>
              )}
            </div>
          </div>
        </DialogHeader>

        <div className="grid gap-8 py-2 md:grid-cols-2">
          <div className="space-y-5">
            <RouteLine from={placeLabel(a.pickupAddress)} to={placeLabel(a.deliveryAddress)} />
            <div className="relative z-0 h-64 overflow-hidden rounded-xl border border-line bg-sunken">
              {hasMap ? (
                <MapView
                  center={[(pickup!.lat + delivery!.lat) / 2, (pickup!.lon + delivery!.lon) / 2]}
                  zoom={11}
                  markers={[
                    { position: [pickup!.lat, pickup!.lon], label: t('expedition.routeexpedition.retrait'), color: '#16a34a' },
                    { position: [delivery!.lat, delivery!.lon], label: t('app.livraison'), color: '#dc2626' },
                  ]}
                  route={route}
                />
              ) : (
                <div className="grid h-full place-items-center text-center text-faint">
                  <div><MapIcon className="mx-auto mb-2 size-7" aria-hidden /><p className="text-[13px]">{points.resolving ? t('user.carte_recherche') : t('user.carte_non_disponible')}</p></div>
                </div>
              )}
            </div>
            {hasMap && points.approximate && <p className="-mt-3 text-[12px] text-mute">{t('user.carte_approximative')}</p>}
            <Metrics
              distance={a.distance}
              duration={a.duration}
              amount={editing ? undefined : a.amount ? t('freelancer.fcfa', { value: formatAmount(a.amount) }) : undefined}
              amountLabel={!editing && !a.amount && quote ? quoteAmountLabel(a.status, t) : undefined}
            />
            {editing && (
              <Field label={t('freelancer.votre_tarif_fcfa')} error={amountInvalid ? t('freelancer.indiquez_un_tarif_positif') : undefined}>
                <Input type="number" min={1} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </Field>
            )}
          </div>

          <div className="space-y-6">
            <section>
              <h4 className="mb-3 text-[11.5px] font-medium uppercase tracking-[0.12em] text-faint">{t('freelancer.details_du_colis')}</h4>
              {p.photoPacket && <img src={p.photoPacket} alt={t('expedition.formulairecolisexpedition.colis')} className="mb-4 aspect-video w-full rounded-xl border border-line object-cover" />}
              {editing ? (
                <div className="space-y-3">
                  <Field label={t('freelancer.designation')}><Input value={designation} onChange={(e) => setDesignation(e.target.value)} /></Field>
                  <Field label={t('freelancer.description')}><Textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
                </div>
              ) : (
                <DescriptionList
                  items={[
                    { label: t('freelancer.designation'), value: p.designation },
                    { label: t('freelancer.description'), value: p.description || t('user.aucune_description_fournie') },
                    { label: t('freelancer.poids'), value: p.weight != null ? t('expedition.paymentstepexpedition.kg', { weight: p.weight }) : null },
                    { label: t('user.dimensions_lxlxh'), value: dimensions },
                  ]}
                />
              )}
              <div className="mt-4 flex flex-wrap gap-1.5">
                {p.fragile && <Tag tone="bad">{t('expedition.formulairecolisexpedition.fragile')}</Tag>}
                {p.isPerishable && <Tag tone="warn">{t('expedition.formulairecolisexpedition.perissable')}</Tag>}
                {a.isInsured && <Tag tone="ok">{t('user.assure_fcfa', { value: a.declaredValue || 0 })}</Tag>}
              </div>
            </section>

            {(a.shipperFirstName || a.shipperLastName || a.recipientFirstName || a.recipientLastName) && (
              <section className="space-y-3">
                <h4 className="text-[11.5px] font-medium uppercase tracking-[0.12em] text-faint">{t('user.point_de_retrait_expediteur')} / {t('expedition.paymentstepexpedition.destinataire')}</h4>
                {[
                  { first: a.shipperFirstName, last: a.shipperLastName, phone: a.shipperPhone, label: t('user.point_de_retrait_expediteur') },
                  { first: a.recipientFirstName, last: a.recipientLastName, phone: a.recipientPhone, label: t('user.point_de_livraison_destinataire') },
                ].filter((c) => c.first || c.last).map((c) => (
                  <div key={c.label} className="flex items-center gap-3 rounded-lg border border-line bg-sunken/50 px-3 py-2.5">
                    <Avatar first={c.first} last={c.last} className="size-9" />
                    <div className="min-w-0 text-[13px]">
                      <p className="text-[11px] text-faint">{c.label}</p>
                      <p className="truncate font-medium text-ink">{c.first} {c.last}</p>
                      {c.phone && <p className="inline-flex items-center gap-1 text-mute tnum"><Phone size={12} aria-hidden />{String(c.phone).replace(/^\+237/, '')}</p>}
                    </div>
                  </div>
                ))}
              </section>
            )}
          </div>
        </div>

        {error != null && <Notice tone="bad" title={t('user.erreur_lors_de_la_mise')}>{errorText(error)}</Notice>}

        <DialogFooter className="flex-col gap-2 border-t border-hair pt-4 sm:flex-row sm:justify-end">
          {editing ? (
            <>
              <Button variant="outline" onClick={() => setEditing(false)} disabled={saving}>{t('admin.annuler')}</Button>
              <Button onClick={save} loading={saving} disabled={amountInvalid}>{t('user.enregistrer')}</Button>
            </>
          ) : footer}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Ce que dit la case « prix » d'une demande de devis sans montant : selon l'avancement, jamais « en attente d'offres » quand des offres sont arrivées ou que le livreur est choisi. */
export function quoteAmountLabel(status: string | undefined, t: (key: string) => string): string | undefined {
  if (status === 'IN_NEGOTIATION') return t('user.offres_recues')
  if (status === 'DRAFT' || status === 'PUBLISHED' || !status) return t('user.en_attente_d_offres')
  return undefined
}
