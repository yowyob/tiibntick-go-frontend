'use client'

import { motion } from 'framer-motion'
import { LogOut, Menu, PanelLeftClose, PanelLeftOpen, Send, Star, Users, X, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useId, useState, type ReactNode } from 'react'

import LanguageSwitcher from '@/components/LanguageSwitcher'
import { ProfileMenu } from '@/components/shell/ProfileMenu'
import { AppLauncher } from '@/components/shell/AppLauncher'
import { NotificationBell } from '@/components/notifications/NotificationBell'
import UserAvatar from '@/components/profile/UserAvatar'
import { AccountNotice } from '@/components/account/AccountNotice'
import { Brand } from '@/components/ui/brand'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Tag } from '@/components/ui/status'
import { useT } from '@/context/I18nContext'
import { TabPane } from '@/components/motion/primitives'
import { cn } from '@/lib/utils'
import { useSidebarCollapsed } from '@/lib/client/use-sidebar-collapsed'

export type NavItem = { id: string; label: string; icon: LucideIcon; /** Libellé court pour la barre du bas. */ short?: string }
export type NavGroup = { id: string; items: NavItem[] }

type Props = {
  groups: NavGroup[]
  active: string
  onSelect: (id: string) => void
  /** Éléments du bas de l'écran sur mobile (4 au plus). */
  dock: string[]
  profile: { name: string; role: string; rating?: string; email?: string }
  /** Onglets ouverts par « Mon profil » et « Paramètres » du menu du compte. */
  profileTab?: string
  settingsTab?: string
  actorId?: string
  onLogout: () => void
  /** Présent seulement pour une session ouverte par SSO : « Changer de compte » (One ID). */
  onSwitchAccount?: () => void
  /** Bouton principal « Envoyer un colis » (espace client). */
  sendParcel?: boolean
  children: ReactNode
}

function NavList({ groups, active, onSelect, onDone, collapsed = false }: Pick<Props, 'groups' | 'active' | 'onSelect'> & { onDone?: () => void; collapsed?: boolean }) {
  const uid = useId()
  return (
    <>
      {groups.map((g, gi) => (
        <div key={g.id} className={cn('space-y-0.5', gi > 0 && 'mt-3 border-t border-hair pt-3')}>
          {g.items.map(({ id, label, icon: Icon }) => {
            const on = id === active
            return (
              <button
                key={id}
                type="button"
                aria-current={on ? 'page' : undefined}
                title={collapsed ? label : undefined}
                aria-label={collapsed ? label : undefined}
                onClick={() => { onSelect(id); onDone?.() }}
                className={cn('relative flex w-full items-center gap-3 rounded-lg py-2 text-left text-[13.5px] transition-colors', collapsed ? 'justify-center px-0' : 'px-3', on ? 'font-medium text-ink' : 'text-mute hover:bg-sunken hover:text-ink')}
              >
                {on && <motion.span layoutId={`${uid}-nav`} className="absolute inset-0 rounded-lg bg-accent-soft" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                <Icon size={collapsed ? 19 : 17} className={cn('relative shrink-0', on && 'text-accent-strong')} aria-hidden />
                {!collapsed && <span className="relative min-w-0 truncate">{label}</span>}
              </button>
            )
          })}
        </div>
      ))}
    </>
  )
}

function ProfileCard({ profile, collapsed = false }: { profile: Props['profile']; collapsed?: boolean }) {
  if (collapsed) return <div className="flex justify-center border-b border-hair py-3" title={profile.name}><UserAvatar className="size-9" /></div>
  return (
    <div className="flex items-center gap-3 border-b border-hair px-4 py-4">
      <UserAvatar className="size-10" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-semibold text-ink">{profile.name || '—'}</p>
        <div className="mt-0.5 flex items-center gap-2">
          <Tag tone="neutral">{profile.role}</Tag>
          {profile.rating && <span className="inline-flex items-center gap-1 text-[12px] text-mute tnum"><Star size={11} className="fill-warn text-warn" aria-hidden />{profile.rating}</span>}
        </div>
      </div>
    </div>
  )
}

/**
 * Coque des espaces connectés : barre du haut, menu latéral (bureau), tiroir (mobile) et barre du bas (mobile).
 * Les entrées de menu sont décrites par données ; la page garde la main sur l'onglet actif.
 */
export function AppShell({ groups, active, onSelect, dock, profile, actorId, onLogout, onSwitchAccount, sendParcel, profileTab = 'profil', settingsTab = 'parametres', children }: Props) {
  const tr = useT()
  const [drawer, setDrawer] = useState(false)
  const [collapsed, toggleSidebar] = useSidebarCollapsed()
  const all = groups.flatMap((g) => g.items)
  const dockItems = dock.map((id) => all.find((i) => i.id === id)).filter(Boolean) as NavItem[]

  // Le tiroir se ferme quand on passe en grand écran.
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)')
    const on = () => mq.matches && setDrawer(false)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  const logoutBlock = (collapsed: boolean) => (
    <div className="space-y-1">
      {onSwitchAccount && (
        <Button type="button" variant="ghost" className={cn('w-full', collapsed ? 'justify-center px-0' : 'justify-start')} onClick={onSwitchAccount} title={collapsed ? tr('shell.switch_account') : undefined} aria-label={tr('shell.switch_account')}>
          <Users />
          {!collapsed && tr('shell.switch_account')}
        </Button>
      )}
      <Button type="button" variant="ghost" className={cn('w-full text-bad hover:bg-bad/10 hover:text-bad', collapsed ? 'justify-center px-0' : 'justify-start')} onClick={onLogout} title={collapsed ? tr('shell.logout') : undefined} aria-label={tr('shell.logout')}>
        <LogOut />
        {!collapsed && tr('shell.logout')}
      </Button>
    </div>
  )

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <header className="sticky top-0 z-40 border-b border-line bg-paper/90 backdrop-blur supports-[backdrop-filter]:bg-paper/80">
        <div className="flex h-14 items-center gap-3 px-4 sm:px-6">
          <Button type="button" variant="ghost" size="icon" className="md:hidden" aria-label={tr('shell.open_menu')} onClick={() => setDrawer(true)}>
            <Menu />
          </Button>
          <Link href="/" aria-label={tr('shell.home')}><Brand /></Link>
          <div className="ml-auto flex items-center gap-1.5">
            {sendParcel && (
              <Button asChild size="sm">
                <Link href="/send-parcel" aria-label={tr('app.envoyer_un_colis')}><Send /><span className="hidden sm:inline">{tr('app.envoyer_un_colis')}</span></Link>
              </Button>
            )}
            <AppLauncher />
            <NotificationBell recipientIds={[actorId]} />
            <ProfileMenu name={profile.name} email={profile.email} space={profile.role} onProfile={() => onSelect(profileTab)} onSettings={() => onSelect(settingsTab)} onSwitchAccount={onSwitchAccount} onLogout={onLogout} />
          </div>
        </div>
      </header>

      <div className="flex flex-1">
        <aside className={cn('sticky top-14 hidden h-[calc(100vh-3.5rem)] shrink-0 flex-col overflow-y-auto border-r border-line bg-paper transition-[width] duration-200 md:flex', collapsed ? 'w-16' : 'w-60')}>
          <div className={cn('flex border-b border-hair', collapsed ? 'justify-center py-2' : 'justify-end px-3 py-2')}>
            <Button type="button" variant="ghost" size="icon-sm" onClick={toggleSidebar} aria-expanded={!collapsed}
              aria-label={collapsed ? tr('shell.sidebar_expand') : tr('shell.sidebar_collapse')} title={collapsed ? tr('shell.sidebar_expand') : tr('shell.sidebar_collapse')}>
              {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            </Button>
          </div>
          <ProfileCard profile={profile} collapsed={collapsed} />
          <nav aria-label={tr('shell.nav')} className={cn('flex-1', collapsed ? 'p-2' : 'p-3')}><NavList groups={groups} active={active} onSelect={onSelect} collapsed={collapsed} /></nav>
          <div className={cn('border-t border-hair', collapsed ? 'p-2' : 'p-3')}>{logoutBlock(collapsed)}</div>
        </aside>

        <main className="min-w-0 flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 xl:px-10 md:pb-8">
          <span className="sr-only" role="status">{all.find((i) => i.id === active)?.label}</span>
          <div className="mb-4 empty:hidden"><AccountNotice onVerifyIdentity={all.some((i) => i.id === 'profil') ? () => onSelect('profil') : undefined} /></div>
          <TabPane id={active}>{children}</TabPane>
        </main>
      </div>

      <nav aria-label={tr('shell.dock')} className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 backdrop-blur md:hidden">
        <div className="grid h-16" style={{ gridTemplateColumns: `repeat(${dockItems.length}, minmax(0, 1fr))` }}>
          {dockItems.map(({ id, label, short, icon: Icon }) => {
            const on = id === active
            return (
              <button key={id} type="button" aria-current={on ? 'page' : undefined} onClick={() => onSelect(id)} className={cn('flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors', on ? 'text-accent-strong' : 'text-mute')}>
                <Icon size={19} aria-hidden />
                {short ?? label}
              </button>
            )
          })}
        </div>
      </nav>

      <Dialog open={drawer} onOpenChange={setDrawer}>
        <DialogContent
          showCloseButton={false}
          className="fixed inset-y-0 left-0 top-0 flex h-full max-h-none w-[min(20rem,calc(100%-3rem))] max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-y-auto rounded-none rounded-r-xl p-0"
        >
          <div className="flex items-center justify-between border-b border-hair px-4 py-3">
            <DialogTitle className="text-[15px] font-semibold">{tr('shell.menu')}</DialogTitle>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={tr('common.fermer')} onClick={() => setDrawer(false)}><X /></Button>
          </div>
          <DialogDescription className="sr-only">{tr('shell.nav')}</DialogDescription>
          <ProfileCard profile={profile} />
          <div className="border-b border-hair px-4 py-3 sm:hidden"><LanguageSwitcher /></div>
          <nav aria-label={tr('shell.nav')} className="flex-1 p-3"><NavList groups={groups} active={active} onSelect={onSelect} onDone={() => setDrawer(false)} /></nav>
          <div className="border-t border-hair p-3">{logoutBlock(false)}</div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
