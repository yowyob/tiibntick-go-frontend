'use client'

import { createIndexedDbStore, indexedDbAvailable } from '@/lib/offlineQueueIdb'
import { createMemoryStore } from '@/lib/offlineQueue'
import { createOfflineDeliveries, type OfflineDeliveries } from '@/services/offlineDeliveries'

const DEVICE_KEY = 'tnt_device_id'
export const QUEUE_EVENT = 'tnt-offline-queue-changed'

function deviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY)
    if (!id) {
      id = crypto.randomUUID()
      localStorage.setItem(DEVICE_KEY, id)
    }
    return id
  } catch {
    return 'unknown'
  }
}

const cache = new Map<string, OfflineDeliveries>()
let memory: ReturnType<typeof createMemoryStore> | null = null

/** File hors-ligne de l'utilisateur connecté (une par utilisateur : on ne mélange jamais deux comptes). */
export function offlineFor(userId: string): OfflineDeliveries {
  let o = cache.get(userId)
  if (!o) {
    memory ??= createMemoryStore()
    o = createOfflineDeliveries({
      store: indexedDbAvailable() ? createIndexedDbStore(userId) : memory,
      userId,
      deviceId: deviceId(),
      onChange: () => window.dispatchEvent(new Event(QUEUE_EVENT)),
    })
    cache.set(userId, o)
  }
  return o
}
