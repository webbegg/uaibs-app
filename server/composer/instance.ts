import type { H3Event } from 'h3'
import { createPageCache, createStoredPageCache, type PageCache } from './page-cache'
import { clientAddress, createRateLimiter, createStoredRateLimiter, type RateLimiter } from './rate-limit'
import { createSingleFlight } from './single-flight'
import type { KeyValueStore } from './store'

// The composer's page cache and model-call limiter, sized from runtime
// config on first use. In memory per server instance by default; with
// NUXT_COMPOSER_SHARED_STORE=true they live in the Nitro storage mount
// `composer` (e.g. Redis), shared by every instance. Single flight is
// always per instance.
let cache: PageCache | undefined
let limiter: RateLimiter | undefined
export const composerFlights = createSingleFlight()

const sharedStore = (event: H3Event): KeyValueStore | undefined =>
  useRuntimeConfig(event).composerSharedStore ? useStorage('composer') : undefined

export function composerCache(event: H3Event): PageCache {
  if (!cache) {
    const { ttlMs } = useRuntimeConfig(event).composerCache
    const store = sharedStore(event)
    cache = store ? createStoredPageCache(store, { ttlMs }) : createPageCache({ ttlMs })
  }
  return cache
}

/** Whether this request may start a composition (model calls), per client IP and overall. */
export function allowCompose(event: H3Event): Promise<boolean> {
  const config = useRuntimeConfig(event).composerRateLimit
  if (!limiter) {
    const store = sharedStore(event)
    const options = { perClient: config.perClient, global: config.global, windowMs: config.windowMs }
    limiter = store ? createStoredRateLimiter(store, options) : createRateLimiter(options)
  }
  const ip = clientAddress({
    forwardedFor: getRequestHeader(event, 'x-forwarded-for'),
    socket: getRequestIP(event),
    trustProxy: config.trustProxy
  })
  return limiter.take(ip)
}
