import { createHash } from 'node:crypto'
import type { KeyValueStore } from './store'

/**
 * Fixed-window limit on model calls, per client and for all clients
 * together. In memory per server instance, or in a shared store for a
 * deployment with several instances.
 */
export interface RateLimiter {
  /** Counts one call; false when the client or the global limit is reached. */
  take: (client: string) => Promise<boolean>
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

export function createRateLimiter({ perClient, global, windowMs, maxClients = 10_000, now = Date.now }: RateLimitOptions): RateLimiter & { clientCount: () => number } {
  const clients = new Map<string, { window: number, count: number }>()
  let total = { window: -1, count: 0 }

  return {
    async take(client) {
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

/**
 * The limit in a shared store, counted across server instances. Each count
 * is a key that lives one window. Reading and writing a count are two
 * steps, so instances racing on the same key can let a few calls more
 * through: a cost guard, not an exact quota.
 */
export function createStoredRateLimiter(store: KeyValueStore, { perClient, global, windowMs, now = Date.now }: Omit<RateLimitOptions, 'maxClients'>): RateLimiter {
  const ttl = Math.ceil(windowMs / 1000)
  const count = async (key: string) => Number(await store.getItem<number>(key)) || 0
  return {
    async take(client) {
      const window = Math.floor(now() / windowMs)
      // Hashed: stores rewrite ':' in keys, which would merge IPv6 clients.
      const clientKey = `rl:${window}:client:${createHash('sha256').update(client).digest('hex').slice(0, 32)}`
      const totalKey = `rl:${window}:total`
      const [mine, all] = await Promise.all([count(clientKey), count(totalKey)])
      if (mine >= perClient || all >= global) return false
      await Promise.all([store.setItem(clientKey, mine + 1, { ttl }), store.setItem(totalKey, all + 1, { ttl })])
      return true
    }
  }
}
