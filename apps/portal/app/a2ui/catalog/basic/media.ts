/** Longest media URL accepted, in characters. */
export const MAX_MEDIA_URL = 2048

// Browsers strip tab and newlines inside URLs and trim the rest, so
// `/\t/host` would load from another site: such URLs are refused outright.
const hasControlOrSpace = (url: string) => [...url].some((c) => {
  const code = c.charCodeAt(0)
  return code <= 0x20 || code === 0x7F
})
const SITE = 'https://site.invalid'

/**
 * An Image or Video URL from agent output or its data model, if it is safe
 * to load: https without credentials, or a path on this site (`/...`).
 * Anything else (http:, javascript:, data:, blob:, `//host`, relative
 * paths, whitespace or control characters, overlong) is dropped and the
 * component shows nothing.
 */
export function mediaUrl(url: unknown): string | undefined {
  if (typeof url !== 'string' || !url || url.length > MAX_MEDIA_URL || hasControlOrSpace(url)) return undefined
  try {
    if (url.startsWith('/')) return new URL(url, SITE).origin === SITE ? url : undefined
    const parsed = new URL(url)
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password ? url : undefined
  } catch {
    return undefined
  }
}

type Variant = 'icon' | 'avatar' | 'smallFeature' | 'mediumFeature' | 'largeFeature' | 'header'
type Fit = 'contain' | 'cover' | 'fill' | 'none' | 'scaleDown'

const VARIANT_CLASS: Record<Variant, string> = {
  icon: 'size-6',
  avatar: 'size-12 rounded-full',
  smallFeature: 'h-24 w-full rounded-md',
  mediumFeature: 'h-48 w-full rounded-lg',
  largeFeature: 'h-72 w-full rounded-lg',
  header: 'h-56 w-full sm:h-80'
}

const FIT_CLASS: Record<Fit, string> = {
  contain: 'object-contain',
  cover: 'object-cover',
  fill: 'object-fill',
  none: 'object-none',
  scaleDown: 'object-scale-down'
}

/** Size and object-fit classes for an Image; unknown values get the spec defaults. */
export function imageClass(variant: unknown, fit: unknown): string {
  const size = Object.hasOwn(VARIANT_CLASS, variant as string) ? VARIANT_CLASS[variant as Variant] : VARIANT_CLASS.mediumFeature
  const fitClass = Object.hasOwn(FIT_CLASS, fit as string) ? FIT_CLASS[fit as Fit] : FIT_CLASS.fill
  return `${size} ${fitClass}`
}
