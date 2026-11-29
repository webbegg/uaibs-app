import type { H3Event } from 'h3'
import { createPageCache, type PageCache } from './page-cache'
import { createRateLimiter, type RateLimiter } from './rate-limit'

// One page cache and one model-call limiter per server instance, sized from
// runtime config on first use.
let cache: PageCache | undefined
let limiter: RateLimiter | undefined

export function composerCache(event: H3Event): PageCache {
  cache ??= createPageCache({ ttlMs: useRuntimeConfig(event).composerCache.ttlMs })
  return cache
}

/** Whether this request may start a composition (model calls), per client IP and overall. */
export function allowCompose(event: H3Event): boolean {
  const config = useRuntimeConfig(event).composerRateLimit
  limiter ??= createRateLimiter({ perClient: config.perClient, global: config.global, windowMs: config.windowMs })
  // X-Forwarded-For is only trusted behind a proxy that sets it; otherwise a
  // client could pick its own key (the global limit still holds).
  const ip = getRequestIP(event, { xForwardedFor: config.trustProxy }) ?? 'unknown'
  return limiter.take(ip)
}
