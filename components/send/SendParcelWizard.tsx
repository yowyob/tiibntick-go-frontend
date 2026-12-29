'use client'

import { ArrowLeft, ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { FocusShell } from '@/components/shell/FocusShell'
import { Button, buttonVariants } from '@/components/ui/button'
import { Notice, PageHeader, Panel, Skeleton } from '@/components/ui/layout'
import { Loading } from '@/components/ui/states'
import { useAuth } from '@/context/AuthContext'
import { useI18n, useT } from '@/context/I18nContext'
import { emptyDesignationDraft, emptyDraft, emptyParcel, STEPS, type SendDraft, type SendMode, type StepId } from '@/lib/send/model'
import { validateParcel, validateSender, type FieldErrors, type RouteEstimate } from '@/lib/send/payload'
import { validateEverything, validateRecipientStep } from '@/lib/send/validation'
import { SendBlocked, submitParcel, type SendResult } from '@/lib/send/submit'
import { getRoute } from '@/services/routing'
import { cn } from '@/lib/utils'
import { ModeStep } from './ModeStep'
import { ParcelForm } from './ParcelForm'
import { PartyForm } from './PartyForm'
import { RecipientStep } from './RecipientStep'
import { ReviewStep } from './ReviewStep'
import { Stepper } from './Stepper'
import { SuccessScreen } from './SuccessScreen'

/** Un brouillon par compte : sur un appareil partagé, on ne reprend jamais l'envoi de quelqu'un d'autre. */
const draftKey = (userId: string) => `tnt.go.send.draft.v2.${userId}`

/** Brouillon neuf : l'expéditeur est la personne connectée (modifiable). */
function freshDraft(user: { firstName?: string; lastName?: string; phone?: string; email?: string; street?: string } | null, language: 'fr' | 'en'): SendDraft {
  const base = emptyDraft(undefined, language)
  if (!user) return base
  return { ...base, sender: { ...base.sender, firstName: user.firstName || '', lastName: user.lastName || '', phone: user.phone || '', email: user.email || '', place: { ...base.sender.place, street: user.street || '' } } }
}

function loadDraft(userId: string): { draft: SendDraft; step: StepId } | null {
  try {
    const raw = localStorage.getItem(draftKey(userId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as { draft?: SendDraft; step?: StepId }
    if (!parsed.draft?.sender || !parsed.draft.recipient || !parsed.draft.parcel) return null
    // Un brouillon d'avant les modes du destinataire n'a pas de désignation : on en pose une vide.
    // Idem pour la valeur déclarée (champ ajouté depuis) : un champ absent reste vide, jamais `undefined`.
    const draft = { ...parsed.draft, designation: { ...emptyDesignationDraft(), ...parsed.draft.designation }, parcel: { ...emptyParcel(), ...parsed.draft.parcel } } as SendDraft
    return { draft, step: STEPS.includes(parsed.step as StepId) ? (parsed.step as StepId) : 'mode' }
  } catch {
    return null
  }
}

const validatorFor = (step: StepId, d: SendDraft): FieldErrors =>
  step === 'mode' ? (d.mode ? {} : { mode: 'required' }) : step === 'sender' ? validateSender(d) : step === 'recipient' ? validateRecipientStep(d) : step === 'parcel' ? validateParcel(d) : validateEverything(d)

export function SendParcelWizard() {
  const tr = useT()
  const { language } = useI18n()
  const { user, loading: authLoading } = useAuth()
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const presetMode = params.get('mode') === 'go' ? 'go' : params.get('mode') === 'freelancer' ? 'freelancer' : null

  const [draft, setDraft] = useState<SendDraft>(() => emptyDraft())
  const [step, setStep] = useState<StepId>('mode')
  const [reached, setReached] = useState(0)
  const [attempted, setAttempted] = useState<Partial<Record<StepId, boolean>>>({})
  const [route, setRoute] = useState<RouteEstimate | null | 'loading'>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<unknown>(undefined)
  const [result, setResult] = useState<SendResult | null>(null)
  const [resumed, setResumed] = useState(false)
  const [ready, setReady] = useState(false)
  const sending = useRef(false)
  /** Rien n'est enregistré tant que la personne n'a pas touché au formulaire (pas de faux « brouillon retrouvé »). */
  const touched = useRef(false)
  const top = useRef<HTMLDivElement>(null)

  // Reprise : brouillon enregistré sur cet appareil, puis expéditeur prérempli depuis le compte.
  useEffect(() => {
    if (authLoading) return // la session est relue du navigateur après le premier rendu
    const saved = user ? loadDraft(user.id) : null
    let base = saved?.draft ?? freshDraft(user, language)
    if (presetMode) base = { ...base, mode: presetMode as SendMode }
    setDraft(base)
    if (saved) {
      setResumed(true)
      setStep(presetMode && !saved.draft.mode ? 'sender' : saved.step)
      setReached(STEPS.indexOf(saved.step))
    } else if (presetMode) {
      setStep('sender')
      setReached(1)
    }
    setReady(true)
    // une seule fois, quand la session est connue
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading])

  useEffect(() => {
    if (!ready || result || !user || !touched.current) return
    try {
      localStorage.setItem(draftKey(user.id), JSON.stringify({ draft, step }))
    } catch {
      /* stockage plein ou refusé : le brouillon n'est pas gardé, rien d'autre à faire */
    }
  }, [draft, step, ready, result, user])

  // Estimation du trajet : facultative, jamais bloquante.
  const coords = useMemo(() => {
    const a = draft.sender.place
    const b = draft.recipient.place
    return Number.isFinite(a.latitude) && Number.isFinite(a.longitude) && Number.isFinite(b.latitude) && Number.isFinite(b.longitude) ? [a.latitude!, a.longitude!, b.latitude!, b.longitude!] : null
  }, [draft.sender.place, draft.recipient.place])
  useEffect(() => {
    if (step !== 'review') return
    if (!coords) { setRoute(null); return }
    let cancelled = false
    setRoute('loading')
    const bikeOnly = draft.parcel.vehicles.length === 1 && draft.parcel.vehicles[0] === 'BIKE'
    getRoute(coords[0], coords[1], coords[2], coords[3], bikeOnly ? 'bike' : 'driving')
      .then((r) => {
        const leg = r?.routes?.[0]
        if (!cancelled) setRoute(leg ? { distanceKm: leg.distance / 1000, durationMinutes: leg.duration / 60 } : null)
      })
      .catch(() => { if (!cancelled) setRoute(null) })
    return () => { cancelled = true }
  }, [step, coords, draft.parcel.vehicles])

  const errors = validatorFor(step, draft)
  const shownErrors = attempted[step] ? errors : {}
  const change = useCallback((patch: Partial<SendDraft>) => {
    touched.current = true
    setDraft((d) => ({ ...d, ...patch }))
  }, [])

  const go = (to: StepId) => {
    touched.current = true
    setStep(to)
    setSubmitError(undefined)
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }))
  }
  const next = () => {
    setAttempted((a) => ({ ...a, [step]: true }))
    if (Object.keys(errors).length) return
    const to = STEPS[STEPS.indexOf(step) + 1]
    setReached((r) => Math.max(r, STEPS.indexOf(to)))
    go(to)
  }
  const back = () => go(STEPS[Math.max(0, STEPS.indexOf(step) - 1)])
  const restart = () => {
    try { if (user) localStorage.removeItem(draftKey(user.id)) } catch { /* rien */ }
    touched.current = false
    setDraft(freshDraft(user, language)); setStep('mode'); setReached(0); setAttempted({}); setResult(null); setSubmitError(undefined); setResumed(false)
    router.replace(pathname)
  }

  async function send() {
    if (sending.current) return // double clic : une seule écriture
    setAttempted((a) => ({ ...a, review: true }))
    if (Object.keys(validateEverything(draft)).length) return
    sending.current = true
    setSubmitting(true)
    setSubmitError(undefined)
    try {
      const title = tr('send.title_of_parcel', { designation: draft.parcel.designation.trim() })
      const out = await submitParcel(draft, { clientId: user?.clientId, route: route && route !== 'loading' ? route : null, title, description: draft.parcel.description.trim() || title })
      try { if (user) localStorage.removeItem(draftKey(user.id)) } catch { /* rien */ }
      setResult(out)
    } catch (e) {
      setSubmitError(e instanceof SendBlocked ? new Error(tr(`send.blocked.${e.code}`)) : e)
    } finally {
      sending.current = false
      setSubmitting(false)
    }
  }

  // ───────────── Portes d'entrée ─────────────
  if (authLoading || !ready) return <FocusShell width="max-w-5xl"><Loading><Skeleton className="h-72 w-full" /></Loading></FocusShell>
  const loginHref = `/login?next=${encodeURIComponent(`/send-parcel${presetMode ? `?mode=${presetMode}` : ''}`)}`
  if (!user) {
    return (
      <FocusShell back={{ href: '/', label: tr('send.back_home') }} width="max-w-xl">
        <Panel>
          <div className="space-y-4 text-center">
            <h1 className="font-serif text-[28px] leading-tight text-ink">{tr('send.gate.title')}</h1>
            <p className="text-[14px] text-mute">{tr('send.gate.text')}</p>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <a href={loginHref} className={buttonVariants({ size: 'lg' })}>{tr('send.gate.login')}</a>
              <Link href="/register" className={buttonVariants({ variant: 'outline', size: 'lg' })}>{tr('send.gate.register')}</Link>
            </div>
          </div>
        </Panel>
      </FocusShell>
    )
  }
  if (!user.clientId) {
    return (
      <FocusShell back={{ href: user.userType === 'LIVREUR' ? '/freelancer' : '/', label: tr('send.back_home') }} width="max-w-xl">
        <Panel>
          <div className="space-y-4 text-center">
            <h1 className="font-serif text-[28px] leading-tight text-ink">{tr('send.noclient.title')}</h1>
            <p className="text-[14px] text-mute">{tr('send.noclient.text')}</p>
            <Link href="/user" className={buttonVariants({ size: 'lg' })}>{tr('send.noclient.cta')}</Link>
          </div>
        </Panel>
      </FocusShell>
    )
  }

  const backTo = { href: user.userType === 'LIVREUR' ? '/freelancer' : '/user', label: tr('send.back_dashboard') }

  if (result) {
    return (
      <FocusShell back={backTo}>
        <SuccessScreen result={result} draft={draft} onAnother={restart} />
      </FocusShell>
    )
  }

  const idx = STEPS.indexOf(step)
  return (
    <FocusShell back={backTo}>
      <div ref={top} />
      <PageHeader eyebrow={tr('send.eyebrow')} title={tr('send.title')} description={tr('send.intro')} />

      {resumed && (
        <div className="mb-5">
          <Notice tone="info" title={tr('send.resumed_title')} action={<Button size="sm" variant="outline" onClick={restart}>{tr('send.restart')}</Button>}>
            {tr('send.resumed_text')}
          </Notice>
        </div>
      )}

      <div className="mb-6"><Stepper current={step} reached={reached} onGo={go} /></div>

      {draft.mode && step !== 'mode' && step !== 'review' && (
        <p className="mb-4 text-[13px] text-mute">
          {tr('send.mode_recap', { mode: tr(`send.mode.${draft.mode}.tag`) })}{' '}
          <button type="button" onClick={() => go('mode')} className="rounded text-accent-strong underline-offset-2 hover:underline">{tr('send.change')}</button>
        </p>
      )}

      <Panel title={tr(`send.steps.${step}`)} description={tr(`send.step_help.${step}`)}>
        {step === 'mode' && (
          <div className="space-y-2">
            <ModeStep value={draft.mode} onChange={(mode) => change({ mode })} />
            {shownErrors.mode && <p role="alert" className="text-[12.5px] text-bad">{tr('send.errors.mode')}</p>}
          </div>
        )}
        {step === 'sender' && <PartyForm prefix="sender" value={draft.sender} onChange={(sender) => change({ sender })} errors={shownErrors} />}
        {step === 'recipient' && draft.mode === 'go' && (
          <RecipientStep draft={draft} onChange={change} errors={shownErrors} clientId={user.clientId} near={Number.isFinite(draft.sender.place.latitude) && Number.isFinite(draft.sender.place.longitude) ? { lat: draft.sender.place.latitude as number, lon: draft.sender.place.longitude as number } : undefined} />
        )}
        {step === 'recipient' && draft.mode !== 'go' && <PartyForm prefix="recipient" value={draft.recipient} onChange={(recipient) => change({ recipient })} errors={shownErrors} clientId={user.clientId} canPickContact near={Number.isFinite(draft.sender.place.latitude) && Number.isFinite(draft.sender.place.longitude) ? { lat: draft.sender.place.latitude as number, lon: draft.sender.place.longitude as number } : undefined} />}
        {step === 'parcel' && <ParcelForm value={draft.parcel} onChange={(parcel) => change({ parcel })} errors={shownErrors} />}
        {step === 'review' && (
          <ReviewStep draft={draft} onChange={change} route={route} errors={shownErrors} onEdit={go} submitting={submitting} submitError={submitError} onSubmit={send} />
        )}
      </Panel>

      {step !== 'review' && (
        <div className={cn('mt-6 flex items-center gap-3', idx === 0 ? 'justify-end' : 'justify-between')}>
          {idx > 0 && (
            <Button type="button" variant="ghost" onClick={back}>
              <ArrowLeft />
              {tr('send.back')}
            </Button>
          )}
          <Button type="button" size="lg" onClick={next}>
            {tr('send.continue')}
            <ArrowRight />
          </Button>
        </div>
      )}
      {step === 'review' && (
        <div className="mt-4 flex justify-start">
          <Button type="button" variant="ghost" onClick={back} disabled={submitting}>
            <ArrowLeft />
            {tr('send.back')}
          </Button>
        </div>
      )}
    </FocusShell>
  )
}
