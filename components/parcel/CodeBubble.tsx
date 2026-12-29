'use client'

import { CheckCircle2, EyeOff, KeyRound, Loader2, RotateCcw, Send } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { CopyCode } from '@/components/ui/copy-code'
import { useT } from '@/context/I18nContext'
import { codeKindLabel, parcelCodeErrorKey, REVEAL_MS, isFinalCodeError, type HandoverCodeKind } from '@/lib/parcelCodes'
import { cn } from '@/lib/utils'
import { revealParcelCode } from '@/services/parcelCodeService'

/** État de lecture d'un code : le code n'existe que dans `shown`, en mémoire de ce composant, jamais ailleurs. */
export type RevealState =
  | { phase: 'masked' }
  | { phase: 'loading' }
  | { phase: 'shown'; kind: HandoverCodeKind; code: string }
  | { phase: 'done'; kind: HandoverCodeKind }
  | { phase: 'error'; messageKey: string; final: boolean }

/**
 * Lecture à la demande du code d'un message. Le code se masque seul après `REVEAL_MS`, dès que l'onglet est quitté ou
 * que la page se ferme, et au démontage ; il n'est ni mis en cache, ni écrit dans un stockage, ni dans l'adresse.
 */
export function useCodeReveal(messageId: string, reveal: typeof revealParcelCode = revealParcelCode) {
  const [state, setState] = useState<RevealState>({ phase: 'masked' })
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const alive = useRef(true)
  /** Nature du code, retenue une fois lue (le code lui-même ne l'est pas) : sert à proposer le transfert. */
  const [kind, setKind] = useState<HandoverCodeKind | null>(null)

  const hide = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    setState((s) => (s.phase === 'shown' ? { phase: 'masked' } : s))
  }, [])

  const show = useCallback(async () => {
    setState({ phase: 'loading' })
    try {
      const r = await reveal(messageId)
      if (!alive.current) return
      setKind(r.kind)
      if (r.state === 'DONE' || !r.code) {
        setState({ phase: 'done', kind: r.kind })
        return
      }
      setState({ phase: 'shown', kind: r.kind, code: r.code })
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(hide, REVEAL_MS)
    } catch (err) {
      if (alive.current) setState({ phase: 'error', messageKey: parcelCodeErrorKey(err), final: isFinalCodeError(err) })
    }
  }, [messageId, reveal, hide])

  const shown = state.phase === 'shown'
  useEffect(() => {
    if (!shown) return
    const onVisibility = () => { if (document.hidden) hide() }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', hide)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', hide)
    }
  }, [shown, hide])

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      if (timer.current) clearTimeout(timer.current)
    }
  }, [])

  return { state, kind, show, hide }
}

/**
 * Bulle d'un message `CODE` : « Code reçu / envoyé », bouton « Afficher le code ». Une étape terminée n'a plus de code
 * à montrer. Le destinataire peut transmettre le code de livraison qu'il a reçu (`onForward`).
 */
export function CodeBubble({ messageId, mine, onForward }: { messageId: string; mine: boolean; onForward?: (messageId: string) => void }) {
  const t = useT()
  const { state, kind, show, hide } = useCodeReveal(messageId)
  const canForward = !!onForward && !mine && kind === 'DELIVERY' && state.phase !== 'done'

  return (
    <div
      data-testid="code-bubble"
      data-phase={state.phase}
      className={cn('w-64 max-w-full space-y-2 rounded-2xl border px-3 py-2.5 text-[13px]', mine ? 'border-accent/40 bg-accent-soft' : 'border-line bg-panel')}
    >
      <p className="flex items-center gap-1.5 font-semibold text-ink">
        {mine ? <Send className="h-3.5 w-3.5 text-accent-strong" aria-hidden /> : <KeyRound className="h-3.5 w-3.5 text-accent-strong" aria-hidden />}
        {state.phase === 'shown' || state.phase === 'done' ? codeKindLabel(state.kind) : mine ? t('parcel.code.sent') : t('parcel.code.received')}
      </p>

      {state.phase === 'done' ? (
        <p role="status" className="flex items-center gap-1.5 text-mute"><CheckCircle2 className="h-4 w-4 text-ok" aria-hidden />{t('parcel.code.done')}</p>
      ) : state.phase === 'shown' ? (
        <div className="space-y-1.5">
          <CopyCode value={state.code} what={codeKindLabel(state.kind)} size="md" />
          <p className="text-[11.5px] text-mute">{t('parcel.code.auto_hide')}</p>
          <Button type="button" size="sm" variant="outline" onClick={hide}><EyeOff className="h-3.5 w-3.5" />{t('parcel.code.hide')}</Button>
        </div>
      ) : (
        <div className="space-y-1.5">
          <p aria-hidden className="font-mono text-[15px] tracking-[0.35em] text-faint">••••••</p>
          {state.phase === 'error' && (
            <p role="alert" className="text-[12px] text-bad">{t(state.messageKey)}</p>
          )}
          {!(state.phase === 'error' && state.final) && (
            <Button type="button" size="sm" variant="outline" onClick={() => void show()} disabled={state.phase === 'loading'} aria-busy={state.phase === 'loading'}>
              {state.phase === 'loading' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : state.phase === 'error' ? <RotateCcw className="h-3.5 w-3.5" /> : null}
              {state.phase === 'error' ? t('expedition.routeexpedition.reessayer') : t('parcel.code.show')}
            </Button>
          )}
        </div>
      )}

      {canForward && (
        <Button type="button" size="sm" variant="ghost" onClick={() => onForward!(messageId)}><Send className="h-3.5 w-3.5" />{t('parcel.forward.action')}</Button>
      )}
    </div>
  )
}
