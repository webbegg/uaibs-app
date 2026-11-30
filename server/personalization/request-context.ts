// What one request tells us about the visitor, without storing anything or
// joining it into an id (research 2026-11-30-audience-signals.md, part A).
// Only headers the browser sends anyway and the page URL; no JavaScript reads
// of the device, no fingerprint. Country, city and timezone need an edge that
// adds geo-IP headers; the IP itself is never read here.
import type { VisitContext } from '../../shared/profile/schema'

export interface Reading {
  id: 'language' | 'country' | 'city' | 'timezone' | 'device' | 'platform' | 'referrer' | 'campaign' | 'clickId' | 'saveData' | 'reducedMotion'
  label: string
  /** The header or URL part it came from. */
  from: string
  /** What we read, or null when the request does not carry it. */
  value: string | null
}

export interface RequestSource {
  headers: Record<string, string | undefined>
  query: Record<string, unknown>
}

const COUNTRY_HEADERS = ['cf-ipcountry', 'x-vercel-ip-country', 'cloudfront-viewer-country', 'x-country-code']
const CITY_HEADERS = ['x-vercel-ip-city', 'cf-ipcity', 'cloudfront-viewer-city']
const TIMEZONE_HEADERS = ['x-vercel-ip-timezone', 'cf-timezone', 'cloudfront-viewer-time-zone']
const CLICK_IDS = ['gclid', 'gbraid', 'wbraid', 'fbclid', 'msclkid', 'ttclid']

const REFERRER_HOSTS: Array<[NonNullable<VisitContext['referrer']>['kind'], RegExp]> = [
  ['meta', /(^|\.)(trivago|kayak|tripadvisor|skyscanner|hotelscombined|momondo)\./],
  ['search', /(^|\.)(google|bing|duckduckgo|yahoo|ecosia|qwant|yandex|baidu)\./],
  ['social', /(^|\.)(facebook|instagram|tiktok|linkedin|pinterest|reddit|youtube|x|twitter|t)\.(com|co)$|^l\.instagram\.com$|^lm\.facebook\.com$/],
  ['email', /(^|\.)(mail\.google|outlook\.live|mail\.yahoo)\./]
]

function first(headers: RequestSource['headers'], names: string[]): [string, string] | undefined {
  for (const name of names) {
    const value = headers[name]?.trim()
    if (value) return [name, value]
  }
  return undefined
}

function referrerKind(referer: string | undefined, utm: Record<string, string>, clickId: string | undefined): NonNullable<VisitContext['referrer']>['kind'] {
  const medium = utm.utm_medium?.toLowerCase()
  if (clickId || medium === 'cpc' || medium === 'paid' || medium === 'display') return 'ad'
  if (medium === 'email' || medium === 'newsletter') return 'email'
  if (medium === 'social') return 'social'
  if (medium === 'metasearch' || medium === 'meta') return 'meta'
  let host: string | undefined
  try {
    host = referer ? new URL(referer).hostname : undefined
  } catch {
    host = undefined
  }
  return (host && REFERRER_HOSTS.find(([, re]) => re.test(host))?.[0]) || 'direct'
}

export function readRequestContext({ headers, query }: RequestSource): { ctx: Partial<VisitContext>, readings: Reading[] } {
  const h = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]))
  const readings: Reading[] = []
  const read = (r: Reading) => (readings.push(r), r.value ?? undefined)

  const lang = h['accept-language']?.split(',')[0]?.split(';')[0]?.trim()
  const locale = read({ id: 'language', label: 'Language', from: 'Accept-Language', value: lang && /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/i.test(lang) ? lang : null })
  const country = first(h, COUNTRY_HEADERS)
  const market = read({ id: 'country', label: 'Country', from: country?.[0] ?? 'edge geo-IP header (none here)', value: country && /^[A-Z]{2}$/i.test(country[1]) && country[1].toUpperCase() !== 'XX' ? country[1].toUpperCase() : null })
  const city = first(h, CITY_HEADERS)
  const cityValue = read({ id: 'city', label: 'City', from: city?.[0] ?? 'edge geo-IP header (none here)', value: city ? decodeURIComponent(city[1]) : null })
  const tz = first(h, TIMEZONE_HEADERS)
  read({ id: 'timezone', label: 'Timezone', from: tz?.[0] ?? 'edge geo-IP header (none here)', value: tz?.[1] ?? null })

  const ua = h['user-agent'] ?? ''
  const mobileHint = h['sec-ch-ua-mobile']
  const device: VisitContext['device'] = /iPad|Tablet/i.test(ua) ? 'tablet' : mobileHint === '?1' || (!mobileHint && /Mobi|Android/i.test(ua)) ? 'mobile' : 'desktop'
  read({ id: 'device', label: 'Device', from: mobileHint ? 'Sec-CH-UA-Mobile' : 'User-Agent', value: device })
  read({ id: 'platform', label: 'Platform', from: 'Sec-CH-UA-Platform', value: h['sec-ch-ua-platform']?.replace(/"/g, '') || null })

  const utm = Object.fromEntries(Object.entries(query)
    .filter(([k, v]) => k.startsWith('utm_') && typeof v === 'string' && v.length <= 100)) as Record<string, string>
  const clickId = CLICK_IDS.find(id => query[id] !== undefined)
  read({ id: 'clickId', label: 'Ad click', from: 'URL (presence only, the id is not kept)', value: clickId ?? null })
  const kind = referrerKind(h.referer, utm, clickId)
  read({ id: 'referrer', label: 'Referrer kind', from: 'Referer + utm_medium', value: kind })
  read({ id: 'campaign', label: 'Campaign', from: 'utm_campaign', value: utm.utm_campaign ?? null })
  read({ id: 'saveData', label: 'Save data', from: 'Save-Data', value: h['save-data'] === 'on' ? 'on' : null })
  read({ id: 'reducedMotion', label: 'Reduced motion', from: 'Sec-CH-Prefers-Reduced-Motion', value: h['sec-ch-prefers-reduced-motion'] ?? null })

  const ctx: Partial<VisitContext> = {
    ...(locale && { locale }),
    ...(market && { market }),
    ...(cityValue && { city: cityValue }),
    device,
    referrer: Object.keys(utm).length ? { kind, utm } : { kind }
  }
  return { ctx, readings }
}
