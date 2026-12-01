// The portal has no business logic of its own: every /api request (the page,
// the stream, actions, tools, demo endpoints) goes to the api, so the browser
// and server rendering keep talking to one origin. Cookies, the query and
// streamed responses (the page's server-sent events) pass through as they are.

/**
 * The visitor's address for the api, which rate-limits compositions per
 * client: the socket address, or behind a trusted proxy the last
 * X-Forwarded-For entry (the one that proxy appended). It replaces whatever
 * X-Forwarded-For the request carried, so a visitor cannot pick their own.
 * Server rendering's own /api calls have no socket and pass "unknown"; they
 * only fetch the standard page, which is not rate-limited (compositions come
 * from the browser's /api/a2ui/stream).
 */
export function forwardedHeaders({ forwardedFor, socket, trustProxy }: { forwardedFor?: string, socket?: string, trustProxy: boolean }) {
  const appended = trustProxy ? forwardedFor?.split(',').at(-1)?.trim() : undefined
  return { 'x-forwarded-for': appended || socket || 'unknown' }
}

/** The api URL for a request path, or undefined when the path would leave the api's /api. */
export function apiTarget(apiUrl: string, path: string): string | undefined {
  const [pathname = ''] = path.split('?')
  let decoded: string
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    return undefined
  }
  if (!/^\/api(\/|$)/.test(pathname) || /(^|\/)\.\.?(\/|$)/.test(decoded) || decoded.includes('\\')) return undefined
  return `${apiUrl.replace(/\/+$/, '')}${path}`
}

export default defineEventHandler((event) => {
  const config = useRuntimeConfig(event)
  const target = apiTarget(config.apiUrl, event.path)
  if (!target) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  return proxyRequest(event, target, {
    headers: forwardedHeaders({
      forwardedFor: getRequestHeader(event, 'x-forwarded-for'),
      socket: getRequestIP(event),
      trustProxy: config.trustProxy
    })
  })
})
