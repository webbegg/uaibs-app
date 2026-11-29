/**
 * Fixed-window limit on model calls, per client and for all clients
 * together. In memory, so per server instance: a shared deployment with
 * several instances needs a shared store (e.g. Redis) instead.
 */
export interface RateLimiter {
  /** Counts one call; false when the client or the global limit is reached. */
  take: (client: string) => boolean
  clientCount: () => number
}

export interface RateLimitOptions {
  /** Calls per client per window. */
  perClient: number
  /** Calls for all clients per window. */
  global: number
  windowMs: number
  /** Clients tracked at once; the oldest are dropped beyond it. */
  maxClients?: number
  now?: () => number
}

export function createRateLimiter({ perClient, global, windowMs, maxClients = 10_000, now = Date.now }: RateLimitOptions): RateLimiter {
  const clients = new Map<string, { window: number, count: number }>()
  let total = { window: -1, count: 0 }

  return {
    take(client) {
      const window = Math.floor(now() / windowMs)
      if (total.window !== window) total = { window, count: 0 }
      let entry = clients.get(client)
      if (!entry || entry.window !== window) {
        clients.delete(client)
        entry = { window, count: 0 }
        clients.set(client, entry)
        while (clients.size > maxClients) clients.delete(clients.keys().next().value!)
      }
      if (entry.count >= perClient || total.count >= global) return false
      entry.count++
      total.count++
      return true
    },
    clientCount: () => clients.size
  }
}
