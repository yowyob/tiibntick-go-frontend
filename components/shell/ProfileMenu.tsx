'use client'

import { ChevronDown, LogOut, Moon, Settings, Sun, UserCircle, Users } from 'lucide-react'
import { useTheme } from 'next-themes'
import { useEffect, useState } from 'react'

import LanguageSwitcher from '@/components/LanguageSwitcher'
import UserAvatar from '@/components/profile/UserAvatar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tag } from '@/components/ui/status'
import { useT } from '@/context/I18nContext'
import { cn } from '@/lib/utils'

type Props = {
  name: string
  email?: string
  /** Libellé de l'espace courant (ex. « Livreur », « Client »). */
  space: string
  onProfile: () => void
  onSettings: () => void
  /** Présent seulement pour une session ouverte par SSO. */
  onSwitchAccount?: () => void
  onLogout: () => void
}

const itemClass = 'flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[13.5px] text-ink transition-colors hover:bg-sunken focus-visible:bg-sunken focus-visible:outline-none'

/**
 * Photo de profil en haut à droite : ouvre le menu du compte (identité, profil, paramètres, thème, langue,
 * changement de compte, déconnexion). Même menu dans toutes les plateformes.
 */
export function ProfileMenu({ name, email, space, onProfile, onSettings, onSwitchAccount, onLogout }: Props) {
  const tr = useT()
  const { resolvedTheme, setTheme } = useTheme()
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const dark = mounted && resolvedTheme === 'dark'
  const run = (action: () => void) => () => { setOpen(false); action() }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={tr('shell.profile_menu')}
          className="group flex items-center gap-1 rounded-full p-0.5 outline-none ring-offset-2 ring-offset-paper transition focus-visible:ring-2 focus-visible:ring-accent"
        >
          <UserAvatar className="size-8" />
          <ChevronDown size={14} className={cn('hidden text-mute transition-transform sm:block', open && 'rotate-180')} aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-0">
        <div className="flex items-center gap-3 border-b border-hair p-4">
          <UserAvatar className="size-11" />
          <div className="min-w-0">
            <p className="truncate text-[14px] font-semibold text-ink">{name || '—'}</p>
            {email && <p className="truncate text-[12px] text-mute">{email}</p>}
            <div className="mt-1"><Tag tone="neutral">{space}</Tag></div>
          </div>
        </div>

        <div className="p-1.5">
          <button type="button" className={itemClass} onClick={run(onProfile)}><UserCircle size={16} aria-hidden />{tr('shell.my_profile')}</button>
          <button type="button" className={itemClass} onClick={run(onSettings)}><Settings size={16} aria-hidden />{tr('shell.settings')}</button>
        </div>

        <div className="space-y-2.5 border-t border-hair p-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] text-mute">{tr('shell.theme')}</span>
            <div role="group" aria-label={tr('shell.theme')} className="inline-flex rounded-full border border-line p-0.5 text-xs">
              {([['light', Sun, 'shell.theme_light'], ['dark', Moon, 'shell.theme_dark']] as const).map(([id, Icon, label]) => {
                const on = (id === 'dark') === dark
                return (
                  <button key={id} type="button" aria-pressed={on} onClick={() => setTheme(id)}
                    className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition-colors', on ? 'bg-accent text-white' : 'text-mute hover:text-ink')}>
                    <Icon size={12} aria-hidden />{tr(label)}
                  </button>
                )
              })}
            </div>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] text-mute">{tr('shell.language')}</span>
            <LanguageSwitcher />
          </div>
        </div>

        <div className="border-t border-hair p-1.5">
          {onSwitchAccount && <button type="button" className={itemClass} onClick={run(onSwitchAccount)}><Users size={16} aria-hidden />{tr('shell.switch_account')}</button>}
          <button type="button" className={cn(itemClass, 'text-bad hover:bg-bad/10')} onClick={run(onLogout)}><LogOut size={16} aria-hidden />{tr('shell.logout')}</button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
