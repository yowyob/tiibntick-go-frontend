'use client'

import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { ErrorState, SkeletonLines } from '@/components/ui/states'
import { readActiveProfile, useAuth } from '@/context/AuthContext'
import { useT } from '@/context/I18nContext'
import { homePathFor, withActiveProfile } from '@/lib/auth-mapper'
import { needsRefresh } from '@/lib/session-refresh'
import { cn } from '@/lib/utils'

type Context = {
  tenantId: string
  organizationId: string | null
  organizationName: string | null
  organizationCode: string | null
  organizationWide: boolean
  agencies: Array<{ agencyId: string; code: string | null; name: string | null; headquarter: boolean }>
  eligible: boolean
  reason: string | null
  current: boolean
}

const PORTAL = '/api/auth/sso/start?prompt=select_account'

/** Changer d'organisation ou d'agence sans se reconnecter : de nouveaux jetons, puis l'application est rechargée. */
export function WorkspaceDialog({ onClose }: { onClose: () => void }) {
  const tr = useT()
  const { user, login, refreshAccessToken } = useAuth()
  const [data, setData] = useState<{ contexts: Context[]; unsupported?: boolean }>()
  const [loadError, setLoadError] = useState<Error>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState<string>()

  /** Un jeton près d'expirer est renouvelé avant l'appel. */
  async function token(): Promise<string> {
    if (!user) throw new Error(tr('workspace.session_expiree'))
    const fresh = needsRefresh(user.token) ? await refreshAccessToken() : user.token
    if (!fresh) throw new Error(tr('workspace.session_expiree'))
    return fresh
  }

  async function load() {
    setLoadError(undefined)
    try {
      const res = await fetch('/api/auth/sso/contexts', { headers: { Authorization: `Bearer ${await token()}` }, cache: 'no-store' })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.message || tr('workspace.indisponible'))
      setData(body)
    } catch (err) {
      setLoadError(err as Error)
    }
  }
  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function choose(c: Context, agencyId: string | null, key: string) {
    setBusy(key)
    setError(undefined)
    try {
      const res = await fetch('/api/auth/sso/contexts', {
        method: 'POST',
        headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenantId: c.tenantId, organizationId: c.organizationId, agencyId }),
        cache: 'no-store',
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.message || tr('workspace.echec'))
      if (body.next) {
        window.location.assign(body.next)
        return
      }
      if (!body.session?.token) throw new Error(tr('workspace.echec'))
      const last = readActiveProfile()
      const session = last ? withActiveProfile(body.session, last) : body.session
      login(session)
      // Les rôles du profil sont à redonner dans le nouvel espace, et aucun écran ne doit garder les anciennes données.
      for (const k of Object.keys(sessionStorage)) if (k.startsWith('tnt.roleSync.')) sessionStorage.removeItem(k)
      window.location.assign(homePathFor(session.userType))
    } catch (err) {
      setError((err as Error).message)
      setBusy(undefined)
    }
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogTitle>{tr('workspace.titre')}</DialogTitle>
        <DialogDescription>{tr('workspace.explication')}</DialogDescription>
        {error && <p role="alert" className="rounded-lg border border-bad/25 bg-bad/[0.05] px-3 py-2.5 text-[13.5px] text-ink">{error}</p>}
        {loadError ? (
          <ErrorState error={loadError} onRetry={() => void load()} />
        ) : !data ? (
          <SkeletonLines lines={4} />
        ) : data.unsupported ? (
          <p className="text-[13.5px] text-mute">{tr('workspace.non_disponible_ici')}</p>
        ) : data.contexts.length === 0 ? (
          <p className="text-[13.5px] text-mute">{tr('workspace.aucune')}</p>
        ) : (
          <ul className="space-y-2">
            {data.contexts.map((c) => {
              const base = `${c.tenantId}:${c.organizationId}`
              const choices = [
                ...(c.organizationWide || c.agencies.length === 0 ? [{ id: null as string | null, label: c.agencies.length ? tr('workspace.toute_l_organisation') : tr('workspace.ouvrir') }] : []),
                ...c.agencies.map((a) => ({ id: a.agencyId as string | null, label: a.name || a.code || a.agencyId.slice(0, 8) })),
              ]
              return (
                <li key={base} className={cn('rounded-xl border px-4 py-3', c.current ? 'border-accent-strong/60' : 'border-line', !c.eligible && 'opacity-60')}>
                  <p className="flex flex-wrap items-center gap-x-3 text-[14px] font-medium text-ink">
                    {c.organizationName || c.organizationCode || tr('workspace.sans_organisation')}
                    {c.current && <span className="text-[12px] text-accent-strong">{tr('workspace.actuelle')}</span>}
                  </p>
                  {c.eligible ? (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {choices.map((choice) => {
                        const key = `${base}:${choice.id}`
                        return (
                          <Button key={key} type="button" size="sm" variant="outline" disabled={!!busy} aria-busy={busy === key} onClick={() => void choose(c, choice.id, key)}>
                            {busy === key ? tr('workspace.en_cours') : choice.label}
                          </Button>
                        )
                      })}
                    </div>
                  ) : (
                    <p className="mt-1 text-[12.5px] text-mute">{c.reason || tr('workspace.non_eligible')}</p>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        <a href={PORTAL} className="justify-self-end text-[13px] font-medium text-ink underline underline-offset-4">{tr('workspace.choisir_sur_yowyob')}</a>
      </DialogContent>
    </Dialog>
  )
}
