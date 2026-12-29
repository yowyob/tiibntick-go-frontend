'use client'

import { KeyRound, MessageSquare, Send, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import { ChatThreadView } from '@/components/chat/ChatThreadView'
import { CodeActionPanel } from '@/components/parcel/CodeActionPanel'
import { CodeBubble } from '@/components/parcel/CodeBubble'
import { useParcelChat } from '@/components/parcel/useParcelChat'
import { useParcelParties } from '@/components/parcel/useParcelParties'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/layout'
import { ErrorState, SkeletonLines } from '@/components/ui/states'
import { Textarea } from '@/components/ui/textarea'
import { useAccount } from '@/context/AccountContext'
import { useAuth } from '@/context/AuthContext'
import { useT } from '@/context/I18nContext'
import { useToast } from '@/hooks/use-toast'
import { MAX_MESSAGE_LENGTH } from '@/lib/chat'
import {
  chatSelfId,
  forwardTargets,
  isParcelChatUnavailable,
  parcelCodeErrorKey,
  partyRoleKey,
  sendableKind,
  targetBody,
  type ParcelParty,
} from '@/lib/parcelCodes'
import { cn } from '@/lib/utils'
import { forwardParcelCode, sendParcelCode } from '@/services/parcelCodeService'
import { listParcelThreads } from '@/services/parcelChatService'

type Panel = { type: 'send'; party: ParcelParty } | { type: 'forward'; messageId: string }

/**
 * Messagerie du colis : une conversation par paire (moi + un interlocuteur), les codes de remise en bulles masquées,
 * l'envoi d'un code avec son avertissement, le transfert du code de livraison par le destinataire.
 */
export function ParcelChatDialog({ parcelId, open, onOpenChange }: { parcelId: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useT()
  const { toast } = useToast()
  const { user } = useAuth()
  const { account } = useAccount()
  const { parties, loading, error, reload } = useParcelParties(parcelId, open)

  const [selected, setSelected] = useState<string | null>(null)
  const [unread, setUnread] = useState<Record<string, number>>({})
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [panelBusy, setPanelBusy] = useState(false)
  const [panelError, setPanelError] = useState<string | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  /** La personne a choisi son interlocuteur (ou l'ouverture s'est déjà placée sur celui qui a écrit) : on ne le change plus. */
  const picked = useRef(false)

  // Première conversation choisie d'office ; la personne garde son choix tant qu'il existe.
  useEffect(() => {
    if (!parties) return
    setSelected((cur) => (cur && parties.others.some((p) => p.key === cur) ? cur : parties.others[0]?.key ?? null))
  }, [parties])

  // « C'est moi » = l'auteur (`senderId`) que le Core inscrit : le `sub` du jeton, pas l'identifiant d'acteur du Kernel.
  const meId = useMemo(
    () => chatSelfId({ token: typeof window !== 'undefined' ? window.localStorage.getItem('token') : null, accountUserId: account?.userId, sessionUserId: user?.id }),
    [account?.userId, user?.id, open],
  )
  const myRoles = parties?.myRoles ?? []
  const me = useMemo(
    () => ({
      id: meId,
      firstName: user?.firstName ?? '',
      lastName: user?.lastName ?? '',
      userType: myRoles.includes('FREELANCER') ? 'LIVREUR' : myRoles[0] ?? 'CLIENT',
    }),
    [meId, user?.firstName, user?.lastName, myRoles],
  )

  const chat = useParcelChat({ deliveryId: parties?.deliveryId ?? '', withKey: selected, me, enabled: open && !!parties })
  const party = parties?.others.find((p) => p.key === selected)

  const refreshUnread = useCallback(async () => {
    if (!parties?.deliveryId) return
    try {
      const threads = await listParcelThreads(parties.deliveryId)
      setUnread(Object.fromEntries(threads.map((x) => [x.with, x.unread])))
      // À l'ouverture, la conversation où l'on a écrit à la personne passe avant la première de la liste.
      if (!picked.current) {
        picked.current = true
        const first = threads.find((x) => x.unread > 0 && parties.others.some((p) => p.key === x.with))
        if (first) setSelected(first.with)
      }
    } catch {
      /* le point de non-lu n'est qu'un confort */
    }
  }, [parties?.deliveryId, parties?.others])
  useEffect(() => { if (open) void refreshUnread() }, [open, refreshUnread, selected])

  useLayoutEffect(() => {
    const el = scroller.current
    if (el) el.scrollTop = el.scrollHeight
  }, [chat.messages, selected, panel])

  const close = (next: boolean) => {
    onOpenChange(next)
    if (!next) { setPanel(null); setPanelError(null); setDraft(''); picked.current = false }
  }

  const submit = async () => {
    const text = draft.trim()
    if (!text || sending) return
    setSending(true)
    setDraft('')
    try { await chat.send(text) } finally { setSending(false) }
  }

  const confirmSend = async (target: ParcelParty) => {
    if (!panel) return
    setPanelBusy(true)
    setPanelError(null)
    try {
      if (panel.type === 'send') {
        const kind = sendableKind(parties!, panel.party)
        if (!kind) return
        await sendParcelCode(parcelId, { kind, ...targetBody(panel.party), remoteAcknowledged: true })
      } else {
        const sent = await forwardParcelCode(panel.messageId, { ...targetBody(target), remoteAcknowledged: true })
        picked.current = true
        setSelected(sent.with ?? target.key)
      }
      toast({ title: t('parcel.remote.sent') })
      setPanel(null)
      chat.reload()
    } catch (err) {
      // Pas de rejeu automatique : la personne lit le refus, ses choix restent à l'écran, elle décide.
      setPanelError(parcelCodeErrorKey(err))
    } finally {
      setPanelBusy(false)
    }
  }

  const kindToSend = parties && party ? sendableKind(parties, party) : null
  const forwards = parties ? forwardTargets(parties) : []
  const isRecipientHere = forwards.length > 0

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="flex max-h-[90vh] max-w-lg flex-col gap-3 overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><MessageSquare className="h-4 w-4" aria-hidden />{t('parcel.chat.title')}</DialogTitle>
          <DialogDescription>{t('parcel.chat.description')}</DialogDescription>
        </DialogHeader>

        {loading && !parties ? (
          <SkeletonLines lines={4} />
        ) : error && !parties ? (
          isParcelChatUnavailable(error)
            ? <EmptyState icon={<MessageSquare size={20} />} title={t('parcel.chat.unavailable')}>{t('parcel.chat.unavailable_hint')}</EmptyState>
            : <ErrorState error={error} onRetry={reload} retrying={loading} />
        ) : parties && parties.others.length === 0 ? (
          <EmptyState icon={<MessageSquare size={20} />} title={t('parcel.chat.nobody')}>{t('parcel.chat.nobody_hint')}</EmptyState>
        ) : parties ? (
          <>
            <div role="group" aria-label={t('parcel.chat.people')} className="flex flex-wrap gap-1.5">
              {parties.others.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  aria-pressed={p.key === selected}
                  onClick={() => { picked.current = true; setSelected(p.key); setPanel(null); setPanelError(null) }}
                  className={cn(
                    'relative rounded-full border px-3 py-1 text-[12.5px] transition-colors focus-visible:outline-2',
                    p.key === selected ? 'border-accent bg-accent-soft font-semibold text-accent-strong' : 'border-line bg-panel text-ink hover:border-accent/50',
                  )}
                >
                  {p.name || t('parcel.party.unnamed')} <span className="text-mute">· {t(partyRoleKey(p.role))}</span>
                  {(unread[p.key] ?? 0) > 0 && p.key !== selected && (
                    <>
                      <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-accent" aria-hidden />
                      <span className="sr-only">{t('parcel.chat.unread')}</span>
                    </>
                  )}
                </button>
              ))}
            </div>

            <div ref={scroller} className="min-h-[200px] flex-1 overflow-y-auto rounded-xl border border-line bg-sunken/40" data-testid="parcel-thread">
              <ChatThreadView
                messages={chat.messages}
                me={meId}
                peerName={party?.name || t('parcel.party.unnamed')}
                loading={chat.loading}
                loadError={chat.loadError}
                onReload={chat.reload}
                onRetry={(k) => void chat.retry(k)}
                onDiscard={chat.discard}
                emptyTitle={t('parcel.chat.empty_title')}
                emptyHint={t('parcel.chat.empty_hint', { name: party?.name || t('parcel.party.unnamed') })}
                renderCode={(m, mine) => (
                  <CodeBubble messageId={m.id} mine={mine} onForward={isRecipientHere ? (id) => { setPanel({ type: 'forward', messageId: id }); setPanelError(null) } : undefined} />
                )}
              />
            </div>

            {panel ? (
              <CodeActionPanel
                title={panel.type === 'send' ? t(kindToSend === 'DELIVERY' ? 'parcel.send.delivery' : 'parcel.send.pickup') : t('parcel.forward.title')}
                fixedTarget={panel.type === 'send' ? panel.party : undefined}
                targets={panel.type === 'forward' ? forwards : undefined}
                busy={panelBusy}
                errorKey={panelError}
                onCancel={() => { setPanel(null); setPanelError(null) }}
                onConfirm={(target) => void confirmSend(target)}
              />
            ) : (
              <div className="space-y-2">
                {kindToSend && party && (
                  <Button type="button" size="sm" variant="outline" onClick={() => { setPanel({ type: 'send', party }); setPanelError(null) }}>
                    <KeyRound className="h-3.5 w-3.5" />{t(kindToSend === 'DELIVERY' ? 'parcel.send.delivery' : 'parcel.send.pickup')}
                  </Button>
                )}
                {chat.contentMasked && (
                  <div role="alert" className="flex items-start gap-2 rounded-lg border border-warn/30 bg-warn/5 px-3 py-2 text-[12.5px] text-ink" data-testid="content-masked-warning">
                    <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" aria-hidden />
                    <p className="min-w-0 flex-1">
                      <span className="font-medium">{t('parcel.chat.masked_title')}</span>{' '}
                      {kindToSend ? t('parcel.chat.masked_hint', { action: t(kindToSend === 'DELIVERY' ? 'parcel.send.delivery' : 'parcel.send.pickup') }) : t('parcel.chat.masked_hint_generic')}
                    </p>
                    <button type="button" onClick={chat.dismissContentMasked} aria-label={t('ui.states.outcome.dismiss')} className="rounded p-0.5 text-faint hover:bg-sunken hover:text-ink"><X className="h-3.5 w-3.5" /></button>
                  </div>
                )}
                <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void submit() }}>
                  <Textarea
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void submit() } }}
                    maxLength={MAX_MESSAGE_LENGTH}
                    rows={2}
                    className="min-h-0 resize-none"
                    placeholder={t('parcel.chat.placeholder')}
                    aria-label={t('chat.negotiationchat.votre_message')}
                  />
                  <Button type="submit" size="icon" loading={sending} disabled={!draft.trim() || !party} aria-label={t('chat.negotiationchat.envoyer')}>
                    <Send />
                  </Button>
                </form>
                <p className="text-[11.5px] text-mute">{t('parcel.chat.no_code_in_text')}</p>
              </div>
            )}
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
