'use client'

import { ArrowLeftRight, Bike, Boxes, Briefcase, Building2, Factory, Grip, Link2, ShieldCheck, ShoppingBag, Store, Truck, UserRound, type LucideIcon } from 'lucide-react'
import { useState } from 'react'

import { WorkspaceDialog } from '@/components/shell/WorkspaceDialog'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ErrorState, SkeletonLines } from '@/components/ui/states'
import { useAuth } from '@/context/AuthContext'
import { useT } from '@/context/I18nContext'

type App = { id: string; name: string; group: 'tiibntick' | 'yowyob'; href: string }

const ICONS: Record<string, LucideIcon> = { site: Truck, admin: ShieldCheck, go: Bike, agency: Building2, point: Store, market: ShoppingBag, link: Link2, stockman: Boxes, fabric: Factory, ksm: Briefcase, account: UserRound }

/** La grille des applications (comme chez Google) et, avec le SSO, le changement d'organisation. */
export function AppLauncher() {
  const tr = useT()
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const [switching, setSwitching] = useState(false)
  const [apps, setApps] = useState<App[]>()
  const [error, setError] = useState<Error>()

  if (!user) return null
  const sso = user.via === 'sso'

  // Les adresses portent l'organisation de la session : on les relit à chaque ouverture.
  async function load() {
    setError(undefined)
    const q = new URLSearchParams()
    if (sso) q.set('sso', '1')
    if (user?.organizationId) q.set('organization_id', user.organizationId)
    if (user?.agencyId) q.set('agency_id', user.agencyId)
    if (user?.userType === 'ADMIN') q.set('admin', '1')
    try {
      const res = await fetch(`/api/auth/sso/apps?${q}`, { cache: 'no-store' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setApps((await res.json()).apps)
    } catch (err) {
      setError(err as Error)
    }
  }

  return (
    <>
      <Popover
        open={open}
        onOpenChange={(v) => {
          setOpen(v)
          if (v) void load()
        }}
      >
        <PopoverTrigger asChild>
          <Button type="button" variant="ghost" size="icon" aria-label={tr('apps.title')} title={tr('apps.title')}>
            <Grip />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="max-h-[75vh] w-[19rem] overflow-y-auto p-2">
          {error ? (
            <ErrorState error={error} onRetry={() => void load()} />
          ) : !apps ? (
            <div className="p-3"><SkeletonLines lines={4} /></div>
          ) : (
            (['tiibntick', 'yowyob'] as const).map((group, i) => (
              <div key={group} className={i > 0 ? 'mt-1 border-t border-hair pt-1' : undefined}>
                <p className="px-2 pb-1 pt-2 text-[10.5px] font-medium uppercase tracking-[0.16em] text-mute">{group === 'tiibntick' ? 'TiiBnTick' : 'Yowyob'}</p>
                <ul className="grid grid-cols-3 gap-1">
                  {apps.filter((a) => a.group === group).map((app) => {
                    const Icon = ICONS[app.id] ?? Grip
                    return (
                      <li key={app.id}>
                        <a href={app.href} className="flex h-full flex-col items-center gap-1.5 rounded-lg px-1 py-2.5 text-center text-[11.5px] leading-tight text-mute transition-colors hover:bg-sunken hover:text-ink">
                          <span className="flex size-9 items-center justify-center rounded-lg border border-line bg-paper">
                            <Icon size={17} strokeWidth={1.7} aria-hidden />
                          </span>
                          {app.name}
                        </a>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))
          )}
          {sso && (
            <button type="button" onClick={() => { setOpen(false); setSwitching(true) }} className="mt-1 flex w-full items-center gap-2.5 border-t border-hair px-2 pb-1 pt-2.5 text-left text-[13px] text-mute transition-colors hover:text-ink">
              <ArrowLeftRight size={14} aria-hidden /> {tr('workspace.titre')}
            </button>
          )}
        </PopoverContent>
      </Popover>
      {switching && <WorkspaceDialog onClose={() => setSwitching(false)} />}
    </>
  )
}
