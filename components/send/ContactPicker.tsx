'use client'

import { BookUser, Search } from 'lucide-react'
import { useMemo, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { EmptyState, Skeleton } from '@/components/ui/layout'
import { ErrorState } from '@/components/ui/states'
import { useT } from '@/context/I18nContext'
import { useQuery } from '@/lib/client/use-query'
import { listContacts, type ContactDTO } from '@/services/contactsService'

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

/** Choisir quelqu'un dans ses contacts plutôt que tout ressaisir (liste du Core, recherche sur la page chargée). */
export function ContactPicker({ clientId, onPick }: { clientId?: string; onPick: (c: ContactDTO) => void }) {
  const tr = useT()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const query = useQuery(() => (open && clientId ? listContacts(clientId) : Promise.resolve([] as ContactDTO[])), [open, clientId], { key: open && clientId ? `contacts:${clientId}` : undefined })
  const list = query.data ?? []
  const shown = useMemo(() => {
    const words = fold(q).split(/\s+/).filter(Boolean)
    return words.length ? list.filter((c) => words.every((w) => fold(`${c.firstName} ${c.lastName} ${c.phone ?? ''} ${c.email ?? ''}`).includes(w))) : list
  }, [list, q])

  if (!clientId) return null
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <BookUser />
        {tr('send.contacts.pick')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{tr('send.contacts.title')}</DialogTitle>
            <DialogDescription>{tr('send.contacts.help')}</DialogDescription>
          </DialogHeader>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden />
            <Input className="pl-9" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('send.contacts.search')} aria-label={tr('send.contacts.search')} />
          </div>
          <div className="max-h-72 overflow-auto">
            {query.data === undefined && query.error ? (
              <ErrorState error={query.error} onRetry={query.reload} retrying={query.loading} />
            ) : query.data === undefined ? (
              <div role="status" aria-busy="true" className="space-y-2">
                <span className="sr-only">{tr('ui.states.loading')}</span>
                {[0, 1, 2].map((i) => <Skeleton key={i} className="h-11 w-full" />)}
              </div>
            ) : list.length === 0 ? (
              <EmptyState title={tr('send.contacts.empty_title')}>{tr('send.contacts.empty_text')}</EmptyState>
            ) : shown.length === 0 ? (
              <EmptyState title={tr('ui.states.search.none_title', { query: q })}>{tr('ui.states.search.none_text')}</EmptyState>
            ) : (
              <ul className="divide-y divide-hair">
                {shown.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => { onPick(c); setOpen(false); setQ('') }} className="flex w-full flex-col px-2 py-2.5 text-left hover:bg-sunken">
                      <span className="text-[14px] font-medium text-ink">{c.firstName} {c.lastName}</span>
                      <span className="text-[12.5px] text-mute">{[c.phone, c.email].filter(Boolean).join(' · ') || '—'}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
