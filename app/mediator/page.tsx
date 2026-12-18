'use client'

import { LogOut } from 'lucide-react'

import LanguageSwitcher from '@/components/LanguageSwitcher'
import { withAuth } from '@/components/hoc/withAuth'
import { MediatorWorkspace } from '@/components/mediator/MediatorWorkspace'
import { Reveal } from '@/components/motion/primitives'
import { ThemeToggle } from '@/components/theme-toggle'
import { Brand } from '@/components/ui/brand'
import { Button } from '@/components/ui/button'
import { Tag } from '@/components/ui/status'
import { useAuth } from '@/context/AuthContext'
import { useT } from '@/context/I18nContext'

function MediatorPage() {
  const tr = useT()
  const { user, logout } = useAuth()
  return (
    <div className="min-h-screen bg-paper">
      <header className="sticky top-0 z-40 border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-[1760px] items-center gap-3 px-5 sm:px-8 xl:px-14">
          <Brand />
          <Tag tone="info">{tr('mediator.role')}</Tag>
          <div className="ml-auto flex items-center gap-1.5">
            <span className="mr-2 hidden text-[13px] text-mute sm:inline">{user?.firstName} {user?.lastName}</span>
            <LanguageSwitcher />
            <ThemeToggle />
            <Button variant="outline" size="sm" onClick={() => logout()}><LogOut />{tr('admin.deconnexion')}</Button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1760px] px-5 py-8 sm:px-8 xl:px-14">
        <Reveal y={14}>
          <MediatorWorkspace actorId={user?.actorId || user?.id || ''} tenantId={user?.tenantId || ''} />
        </Reveal>
      </main>
    </div>
  )
}

export default withAuth(MediatorPage, ['MEDIATOR'])
