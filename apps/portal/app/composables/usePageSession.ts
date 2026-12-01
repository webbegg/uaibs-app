import type { ActionPayload } from '@a2ui/web_core'
import type { QuoteView } from '@uai/storefront/page-data'
import { createHotelMeta } from '~/a2ui/catalog/hotel/meta'
import { createPageSession, type ActionResponse, type PageSession } from '~/a2ui/page/page-session'

/** What the booking page needs from the page: the chosen quote and how to format it. */
export interface BookingHandoff {
  quote: QuoteView
  locale: string
  currency: string
}

/** The quote handed from `/` to `/booking`. Display only: checkout must quote again on the server. */
export const useBookingHandoff = () => useState<BookingHandoff | undefined>('booking-handoff', () => undefined)

/**
 * A booking page session for this component: actions go to
 * POST /api/a2ui/action (with the demo persona), failures show a toast in
 * the page's language, and a chosen room scrolls the summary into view on
 * small screens. Disposed on unmount, and after the server render.
 */
export function usePageSession(onClientAction: (action: ActionPayload, session: PageSession) => void): PageSession {
  const toast = useToast()
  const persona = usePersonaQuery()

  const meta = () => {
    const m = session.surface.value?.dataModel.get('/meta') as { locale?: string, currency?: string } | undefined
    return createHotelMeta(m?.locale, m?.currency)
  }

  const session: PageSession = createPageSession({
    post: body => $fetch<ActionResponse>('/api/a2ui/action', { method: 'POST', body, query: persona.value }),
    onClientAction: action => onClientAction(action, session),
    onError: (action, detail) => {
      console.warn(`[page] ${action.name} failed`, detail ?? '')
      toast.add({ color: 'error', icon: 'i-lucide-circle-alert', title: meta().t('actionFailed') })
    },
    onApplied: (action) => {
      if (action.name === 'selectRoom') revealSummary()
    }
  })

  if (import.meta.server) useNuxtApp().hook('app:rendered', () => session.dispose())
  onBeforeUnmount(() => session.dispose())
  return session
}

/** Scrolls the reservation summary into view if it is off screen (it follows the rooms on phones). */
function revealSummary() {
  requestAnimationFrame(() => {
    const summary = document.querySelector<HTMLElement>('[data-a2ui-type="RateSummary"]')
    if (!summary) return
    const { top, bottom } = summary.getBoundingClientRect()
    if (top < 0 || bottom > window.innerHeight) summary.scrollIntoView({ behavior: 'smooth', block: 'center' })
  })
}
