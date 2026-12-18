'use client'

import { useT } from '@/context/I18nContext'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { type InboxItem, fetchInbox, markAllRead, markRead } from '@/services/inboxService'
import { announceNewNotifications, createSeenTracker } from '@/lib/inboxEvents'

const POLL_MS = 60_000
const MAX_BACKOFF_MS = 10 * 60_000

/** Délai avant la prochaine relève : 1 min, doublé à chaque échec consécutif, plafonné à 10 min. */
export function nextPollDelay(failures: number): number {
  return Math.min(POLL_MS * 2 ** Math.max(0, failures), MAX_BACKOFF_MS)
}

interface Props {
  /** Conservé pour les appelants : la boîte est celle de l'utilisateur connecté, lue côté Core par son jeton. */
  recipientIds?: Array<string | undefined>
  className?: string
}

export function NotificationBell({ className }: Props) {
  const tr = useT()
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [items, setItems] = useState<InboxItem[]>([])
  const [available, setAvailable] = useState(true)
  const [unread, setUnread] = useState(0)

  const failures = useRef(0)
  const seen = useRef(createSeenTracker())

  /** Retourne true si la relève a abouti (le Core a répondu), false sur panne. */
  const load = useCallback(async (): Promise<boolean> => {
    setLoading(true)
    try {
      const r = await fetchInbox()
      setItems(r.items)
      setUnread(r.unread)
      announceNewNotifications(seen.current.fresh(r.items))
      setAvailable(r.available)
      failures.current = 0
      return true
    } catch {
      // Core indisponible (502/409/réseau…) : on le dit, on ne bombarde pas.
      setAvailable(false)
      failures.current += 1
      return false
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { if (open) void load() }, [open, load])
  // Pastille à jour sans ouvrir la cloche : relève au montage puis chaque minute, avec un délai croissant tant que
  // le Core échoue, et à l'arrêt quand l'onglet est caché (reprise à son retour).
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopped = false
    const schedule = () => {
      if (stopped) return
      timer = setTimeout(async () => {
        if (!document.hidden) await load()
        schedule()
      }, nextPollDelay(failures.current))
    }
    void load().then(schedule)
    const onVisible = () => { if (!document.hidden) void load() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stopped = true
      if (timer) clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [load])

  const readOne = async (n: InboxItem) => {
    if (n.read) return
    setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)))
    setUnread((u) => Math.max(0, u - 1))
    try { await markRead(n.id) } catch { void load() }
  }
  const readAll = async () => {
    setItems((prev) => prev.map((x) => ({ ...x, read: true })))
    setUnread(0)
    try { await markAllRead() } catch { void load() }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={tr('notifications.notificationbell.notifications')} className={className ?? 'relative text-foreground/90 hover:text-accent-strong hover:bg-primary/10'}>
          <Bell className="w-5 h-5" />
          {unread > 0 && <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-primary" />}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <span className="font-semibold text-sm">{tr('notifications.notificationbell.notifications')}</span>
          {unread > 0 && <button type="button" onClick={readAll} className="text-xs text-accent-strong hover:underline">{tr('notifications.notificationbell.tout_lire')}</button>}
        </div>
        <div className="max-h-80 overflow-y-auto">
          {loading ? (
            <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-accent-strong" /></div>
          ) : !available ? (
            <p className="px-4 py-6 text-sm text-muted-foreground text-center">{tr('notifications.notificationbell.les_notifications_ne_sont_pas')}</p>
          ) : items.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted-foreground text-center">{tr('notifications.notificationbell.aucune_notification')}</p>
          ) : (
            items.slice(0, 30).map((n) => (
              <button type="button" key={n.id} onClick={() => readOne(n)} className={`block w-full px-4 py-3 border-b last:border-0 text-left ${n.read ? '' : 'bg-accent-soft'}`}>
                {n.title && <p className="text-sm font-semibold text-foreground break-words">{n.title}</p>}
                <p className="text-sm text-foreground/90 break-words">{n.message || tr('notifications.notificationbell.notification')}</p>
                {n.createdAt && <p className="text-[10px] text-muted-foreground mt-1">{new Date(n.createdAt).toLocaleString()}</p>}
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
