import { lookup } from './layout'

// Basic catalog icon names (catalogs/basic/v1) mapped to Lucide icons.
export const FALLBACK_ICON = 'i-lucide-circle-help'

export const BASIC_ICONS: Record<string, string> = {
  accountCircle: 'i-lucide-circle-user',
  add: 'i-lucide-plus',
  arrowBack: 'i-lucide-arrow-left',
  arrowForward: 'i-lucide-arrow-right',
  attachFile: 'i-lucide-paperclip',
  calendarToday: 'i-lucide-calendar',
  call: 'i-lucide-phone',
  camera: 'i-lucide-camera',
  check: 'i-lucide-check',
  close: 'i-lucide-x',
  delete: 'i-lucide-trash-2',
  download: 'i-lucide-download',
  edit: 'i-lucide-pencil',
  event: 'i-lucide-calendar-days',
  error: 'i-lucide-circle-alert',
  fastForward: 'i-lucide-fast-forward',
  favorite: 'i-lucide-heart',
  favoriteOff: 'i-lucide-heart-off',
  folder: 'i-lucide-folder',
  help: 'i-lucide-circle-help',
  home: 'i-lucide-house',
  info: 'i-lucide-info',
  locationOn: 'i-lucide-map-pin',
  lock: 'i-lucide-lock',
  lockOpen: 'i-lucide-lock-open',
  mail: 'i-lucide-mail',
  menu: 'i-lucide-menu',
  moreVert: 'i-lucide-ellipsis-vertical',
  moreHoriz: 'i-lucide-ellipsis',
  notificationsOff: 'i-lucide-bell-off',
  notifications: 'i-lucide-bell',
  pause: 'i-lucide-pause',
  payment: 'i-lucide-credit-card',
  person: 'i-lucide-user',
  phone: 'i-lucide-smartphone',
  photo: 'i-lucide-image',
  play: 'i-lucide-play',
  print: 'i-lucide-printer',
  refresh: 'i-lucide-refresh-cw',
  rewind: 'i-lucide-rewind',
  search: 'i-lucide-search',
  send: 'i-lucide-send',
  settings: 'i-lucide-settings',
  share: 'i-lucide-share-2',
  shoppingCart: 'i-lucide-shopping-cart',
  skipNext: 'i-lucide-skip-forward',
  skipPrevious: 'i-lucide-skip-back',
  star: 'i-lucide-star',
  starHalf: 'i-lucide-star-half',
  starOff: 'i-lucide-star-off',
  stop: 'i-lucide-square',
  upload: 'i-lucide-upload',
  visibility: 'i-lucide-eye',
  visibilityOff: 'i-lucide-eye-off',
  volumeDown: 'i-lucide-volume-1',
  volumeMute: 'i-lucide-volume',
  volumeOff: 'i-lucide-volume-x',
  volumeUp: 'i-lucide-volume-2',
  warning: 'i-lucide-triangle-alert'
}

/** Nuxt UI icon for a basic-catalog icon name; unknown names get the fallback. */
export function iconFor(name: unknown): string {
  return lookup(BASIC_ICONS, name) ?? FALLBACK_ICON
}

/** Longest custom icon path accepted, in characters. */
export const MAX_SVG_PATH = 2000
const PATH_DATA = /^[MLHVCSQTAZ0-9eE.,+\-\s]+$/i

/**
 * The path of a custom icon (`{ svgPath }`), if it is plain SVG path data of
 * bounded length; otherwise none, and the fallback icon is shown. The path
 * comes from agent output.
 */
export function svgPathOf(name: unknown): string | undefined {
  const path = typeof name === 'object' && name ? (name as { svgPath?: unknown }).svgPath : undefined
  return typeof path === 'string' && path.length <= MAX_SVG_PATH && PATH_DATA.test(path) ? path : undefined
}
