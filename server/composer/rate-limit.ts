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
  /**
   * Clients tracked at once. Beyond it, clients from past windows are
   * dropped; if all are from this window, new clients are refused until it
   * ends (so a flood of addresses cannot reset a limited client).
   */
  maxClients?: number
  now?: () => number
}

/**
 * The address to limit by. Behind a trusted proxy, the last X-Forwarded-For
 * entry: the one the proxy appended. Earlier entries come from the client
 * and can be anything. Otherwise the socket address.
 */
export function clientAddress({ forwardedFor, socket, trustProxy }: { forwardedFor?: string, socket?: string, trustProxy: boolean }): string {
  const appended = trustProxy ? forwardedFor?.split(',').at(-1)?.trim() : undefined
  return appended || socket || 'unknown'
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
        if (clients.size >= maxClients) {
          for (const [key, e] of clients) if (e.window !== window) clients.delete(key)
          if (clients.size >= maxClients) return false
        }
        entry = { window, count: 0 }
        clients.set(client, entry)
      }
      if (entry.count >= perClient || total.count >= global) return false
      entry.count++
      total.count++
      return true
    },
    clientCount: () => clients.size
  }
}
