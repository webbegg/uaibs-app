import { createHash } from 'node:crypto'
import type { KeyValueStore } from './store'

/**
 * Composed pages (the model's components, without data) by page key. The key
 * is a hash of everything the model saw, so a cached page is exactly what the
 * model would have written for this visitor: the cache can never show one
 * visitor's copy to a visitor with a different brief. How many visitors share
 * a key depends on how coarse the brief is.
 */
export interface PageCache {
  get: (key: string) => Promise<unknown[] | undefined>
  set: (key: string, messages: unknown[]) => Promise<void>
}

export interface PageCacheOptions {
  maxEntries?: number
  ttlMs?: number
  now?: () => number
}

export function pageKey(system: string, brief: string): string {
  return createHash('sha256').update(system).update('\0').update(brief).digest('hex')
}

/** In-memory LRU with a time limit. One per server instance. */
export function createPageCache({ maxEntries = 500, ttlMs = 60 * 60_000, now = Date.now }: PageCacheOptions = {}): PageCache {
  const entries = new Map<string, { messages: unknown[], expires: number }>()
  return {
    async get(key) {
      const entry = entries.get(key)
      if (!entry) return undefined
      entries.delete(key)
      if (entry.expires <= now()) return undefined
      entries.set(key, entry) // most recently used last
      return structuredClone(entry.messages)
    },
    async set(key, messages) {
      entries.delete(key)
      entries.set(key, { messages: structuredClone(messages), expires: now() + ttlMs })
      while (entries.size > maxEntries) entries.delete(entries.keys().next().value!)
    }
  }
}

/**
 * The cache in a shared store (Redis behind `useStorage`), so every server
 * instance serves a page any of them composed. The store bounds its size.
 */
export function createStoredPageCache(store: KeyValueStore, { ttlMs = 60 * 60_000, now = Date.now }: Omit<PageCacheOptions, 'maxEntries'> = {}): PageCache {
  const item = (key: string) => `page:${key}`
  return {
    async get(key) {
      const entry = await store.getItem<{ messages: unknown[], expires: number }>(item(key))
      return entry && entry.expires > now() ? structuredClone(entry.messages) : undefined
    },
    async set(key, messages) {
      await store.setItem(item(key), { messages, expires: now() + ttlMs }, { ttl: Math.ceil(ttlMs / 1000) })
    }
  }
}
