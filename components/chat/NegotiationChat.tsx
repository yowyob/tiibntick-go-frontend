'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { MessageSquare, Send, X, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  ChatMessageDTO,
  getChatMessages,
  sendChatMessage,
} from '@/services/announcementService'
import { cn } from '@/lib/utils'

type Props = {
  announcementId: string
  currentUserId: string
  currentUserType?: string
  deliveryPersonId?: string
  peerName?: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
  className?: string
}

export default function NegotiationChat({
  announcementId,
  currentUserId,
  currentUserType,
  deliveryPersonId,
  peerName = 'Livreur',
  open: controlledOpen,
  onOpenChange,
  className,
}: Props) {
  const [internalOpen, setInternalOpen] = useState(false)
  const open = controlledOpen ?? internalOpen
  const setOpen = (v: boolean) => {
    onOpenChange?.(v)
    if (controlledOpen === undefined) setInternalOpen(v)
  }

  const [messages, setMessages] = useState<ChatMessageDTO[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [sending, setSending] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    if (!announcementId) return
    setLoading(true)
    try {
      const data = await getChatMessages(announcementId)
      setMessages(data)
    } catch {
      /* ignore */
    } finally {
      setLoading(false)
    }
  }, [announcementId])

  useEffect(() => {
    if (!open) return
    load()
    const t = setInterval(load, 4000)
    return () => clearInterval(t)
  }, [open, load])

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, open])

  const handleSend = async () => {
    const text = input.trim()
    if (!text || !currentUserId) return
    setSending(true)
    try {
      const msg = await sendChatMessage(
        announcementId,
        currentUserId,
        text,
        deliveryPersonId
      )
      setMessages((prev) => [...prev, msg])
      setInput('')
    } catch {
      /* ignore */
    } finally {
      setSending(false)
    }
  }

  if (!open) {
    return (
      <Button
        type="button"
        size="sm"
        variant="outline"
        className={cn('gap-2 border-orange-300 text-orange-700 hover:bg-primary/10', className)}
        onClick={() => setOpen(true)}
      >
        <MessageSquare className="w-4 h-4" />
        Marchander
      </Button>
    )
  }

  return (
    <div className={cn('flex flex-col border border-orange-200 rounded-xl bg-card shadow-sm overflow-hidden', className)}>
      <div className="flex items-center justify-between px-3 py-2 bg-primary/10 border-b border-orange-100">
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare className="w-4 h-4 text-orange-600 shrink-0" />
          <p className="text-sm font-semibold text-foreground truncate">
            Négociation — {peerName}
          </p>
        </div>
        <button type="button" onClick={() => setOpen(false)} className="p-1 rounded hover:bg-primary/15">
          <X className="w-4 h-4 text-muted-foreground" />
        </button>
      </div>

      <div ref={scrollRef} className="h-48 overflow-y-auto p-3 space-y-2 bg-muted">
        {loading && messages.length === 0 ? (
          <div className="flex justify-center py-8">
            <Loader2 className="w-5 h-5 animate-spin text-orange-500" />
          </div>
        ) : messages.length === 0 ? (
          <p className="text-xs text-center text-muted-foreground py-6">
            Aucun message. Proposez un prix ou discutez les conditions.
          </p>
        ) : (
          messages.map((m) => {
            const mine = m.senderId === currentUserId
            return (
              <div key={m.id} className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
                <div
                  className={cn(
                    'max-w-[80%] rounded-2xl px-3 py-2 text-sm',
                    mine ? 'bg-orange-500 text-white' : 'bg-card border border-border text-foreground'
                  )}
                >
                  {!mine && (
                    <p className="text-[10px] font-semibold opacity-70 mb-0.5">
                      {m.sender.firstName} {m.sender.lastName}
                      {m.sender.userType === 'LIVREUR' ? ' · Livreur' : ' · Client'}
                    </p>
                  )}
                  <p>{m.content}</p>
                  <p className={cn('text-[10px] mt-1', mine ? 'text-orange-100' : 'text-muted-foreground')}>
                    {new Date(m.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
              </div>
            )
          })
        )}
      </div>

      <div className="flex gap-2 p-2 border-t bg-card">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            currentUserType === 'LIVREUR'
              ? 'Ex: Je peux le faire à 2500 FCFA…'
              : 'Ex: Pouvez-vous descendre à 2000 ?'
          }
          className="h-9 text-sm"
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleSend()
          }}
        />
        <Button
          size="sm"
          className="bg-orange-500 hover:bg-orange-600 text-white shrink-0"
          disabled={sending || !input.trim()}
          onClick={handleSend}
        >
          {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </Button>
      </div>
    </div>
  )
}
