import type { H3Event } from 'h3'
import { createPageCache, type PageCache } from './page-cache'
import { clientAddress, createRateLimiter, type RateLimiter } from './rate-limit'
import { createSingleFlight } from './single-flight'

// One page cache, one model-call limiter and one single flight per server
// instance, sized from runtime config on first use. All in memory: with
// several instances each keeps its own cache and its own count, so the
// global limit is per instance. Moving them to a shared store would be the
// step for such a deployment; not needed for one instance.
let cache: PageCache | undefined
let limiter: RateLimiter | undefined
export const composerFlights = createSingleFlight()

export function composerCache(event: H3Event): PageCache {
  cache ??= createPageCache({ ttlMs: useRuntimeConfig(event).composerCache.ttlMs })
  return cache
}

/** Whether this request may start a composition (model calls), per client IP and overall. */
export function allowCompose(event: H3Event): boolean {
  const config = useRuntimeConfig(event).composerRateLimit
  limiter ??= createRateLimiter({ perClient: config.perClient, global: config.global, windowMs: config.windowMs })
  const ip = clientAddress({
    forwardedFor: getRequestHeader(event, 'x-forwarded-for'),
    socket: getRequestIP(event),
    trustProxy: config.trustProxy
  })
  return limiter.take(ip)
}
