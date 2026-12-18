/**
 * Flux SSE authentifié par en-tête `Authorization` (EventSource ne sait pas en envoyer, et
 * mettre le JWT dans l'URL l'exposerait dans les journaux). Reconnexion avec attente croissante.
 *
 * Retourne une fonction d'arrêt.
 */
export function openAuthedEventStream(
  url: string,
  getToken: () => string | null,
  onData: (data: string) => void,
  onStatus?: (status: 'open' | 'error', detail?: string) => void,
): () => void {
  const controller = new AbortController()
  let stopped = false

  const run = async () => {
    let delay = 2000
    while (!stopped) {
      try {
        const token = getToken()
        const res = await fetch(url, {
          headers: { Accept: 'text/event-stream', ...(token ? { Authorization: `Bearer ${token.trim()}` } : {}) },
          cache: 'no-store',
          signal: controller.signal,
        })
        if (!res.ok || !res.body) {
          // 401/403/404 : inutile d'insister vite ; on réessaie lentement.
          onStatus?.('error', `HTTP ${res.status}`)
          delay = Math.min(delay * 2, 60000)
        } else {
          onStatus?.('open')
          const openedAt = Date.now()
          const reader = res.body.getReader()
          const decoder = new TextDecoder()
          let buffer = ''
          while (!stopped) {
            const { done, value } = await reader.read()
            if (done) break
            buffer += decoder.decode(value, { stream: true })
            let sep: number
            while ((sep = buffer.search(/\r?\n\r?\n/)) >= 0) {
              const block = buffer.slice(0, sep)
              buffer = buffer.slice(sep).replace(/^\r?\n\r?\n/, '')
              const data = block
                .split(/\r?\n/)
                .filter((l) => l.startsWith('data:'))
                .map((l) => l.slice(5).replace(/^ /, ''))
                .join('\n')
              if (data) onData(data)
            }
          }
          // A stream that held for a while is healthy: reconnect quickly. One that is closed right after it
          // opened (proxy cut, server restart loop) must back off, otherwise it reconnects in a storm.
          delay = Date.now() - openedAt >= 30000 ? 2000 : Math.min(delay * 2, 60000)
        }
      } catch (err: any) {
        if (stopped || err?.name === 'AbortError') return
        onStatus?.('error', err?.message)
        delay = Math.min(delay * 2, 60000)
      }
      if (stopped) return
      await new Promise((r) => setTimeout(r, delay))
    }
  }

  void run()
  return () => {
    stopped = true
    controller.abort()
  }
}
