'use client'

import { ShieldAlert } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { useT } from '@/context/I18nContext'
import type { ParcelParty } from '@/lib/parcelCodes'

/**
 * Envoi ou transfert d'un code à une autre personne. Envoyer un code à distance l'expose : l'avertissement est dit
 * d'abord, et rien ne part sans la confirmation de la personne (le Core la réclame aussi : 409 sinon).
 */
export function CodeActionPanel({
  title,
  targets,
  fixedTarget,
  busy,
  errorKey,
  onCancel,
  onConfirm,
}: {
  title: string
  /** Plusieurs destinataires possibles (transfert) : la personne en choisit un. */
  targets?: ParcelParty[]
  /** Un seul destinataire (envoi) : nommé, sans choix. */
  fixedTarget?: ParcelParty
  busy: boolean
  errorKey: string | null
  onCancel: () => void
  onConfirm: (target: ParcelParty) => void
}) {
  const t = useT()
  const warnId = useId()
  const panel = useRef<HTMLElement>(null)
  // Le bouton qui a ouvert ce panneau disparaît : le focus (clavier, lecteur d'écran) arrive sur le panneau, dont l'intitulé est lu.
  useEffect(() => { panel.current?.focus() }, [])
  const [acknowledged, setAcknowledged] = useState(false)
  const [chosen, setChosen] = useState<string>(targets?.[0]?.key ?? '')
  const target = fixedTarget ?? targets?.find((p) => p.key === chosen)

  return (
    <section ref={panel} tabIndex={-1} aria-label={title} className="space-y-3 outline-none rounded-xl border border-warn/30 bg-warn/5 p-3 text-[13px]" data-testid="code-action-panel">
      <p className="flex items-center gap-2 font-semibold text-ink"><ShieldAlert className="h-4 w-4 text-warn" aria-hidden />{title}</p>
      <p id={warnId} className="text-ink">{t('parcel.remote.warning')}</p>

      {fixedTarget ? (
        <p className="text-mute">{t('parcel.remote.to', { name: fixedTarget.name || t('parcel.party.unnamed') })}</p>
      ) : (
        <fieldset className="space-y-1.5">
          <legend className="mb-1 text-mute">{t('parcel.forward.choose')}</legend>
          {(targets ?? []).map((p) => (
            <label key={p.key} className="flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-panel px-2.5 py-2">
              <input type="radio" name="code-target" value={p.key} checked={chosen === p.key} onChange={() => setChosen(p.key)} />
              <span>{p.name || t('parcel.party.unnamed')}</span>
              <span className="text-[11.5px] text-mute">· {t(p.role === 'RELAY' ? 'chat.role.relay' : 'chat.role.courier')}</span>
            </label>
          ))}
        </fieldset>
      )}

      <label className="flex cursor-pointer items-start gap-2">
        <input type="checkbox" className="mt-0.5" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} aria-describedby={warnId} />
        <span>{t('parcel.remote.confirm')}</span>
      </label>

      {errorKey && <p role="alert" className="text-bad">{t(errorKey)}</p>}

      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="outline" onClick={onCancel} disabled={busy}>{t('admin.annuler')}</Button>
        <Button type="button" size="sm" loading={busy} disabled={!acknowledged || !target} onClick={() => target && onConfirm(target)}>
          {t('parcel.remote.send')}
        </Button>
      </div>
    </section>
  )
}
