import type { PageSession } from '~/a2ui/page/page-session'
import { modelContextOf, registerTools, type ToolSpec } from '~/webmcp/adapter'

/** Read on the page itself: no server call, and nothing from the visitor profile. */
const PAGE_CONTEXT: ToolSpec = {
  name: 'getPageContext',
  description: 'Returns what the booking page shows now: the hotel, the stay searched (dates and guests), the rooms with their prices, the offers and the chosen quote. Call it first; prices are taxes included.',
  inputSchema: { type: 'object', properties: {} },
  annotations: { readOnlyHint: true, consequentialHint: false, untrustedContentHint: false }
}

const PAGE_PATHS = ['meta', 'hotel', 'booking', 'rooms', 'offers', 'quote'] as const

/** How long the indicator stays after the last tool call. */
const LINGER_MS = 3_000

/**
 * Offers the page's booking actions to the visitor's browser agent through
 * WebMCP, where the browser supports it. A tool call goes through the page
 * session like a click, so the visitor sees the page change. `agentActive`
 * is true while an agent is using the page.
 */
export function useWebMcp(session: PageSession) {
  const agentActive = ref(false)
  const ctl = new AbortController()
  let linger: ReturnType<typeof setTimeout> | undefined

  const onActivity = (active: boolean) => {
    agentActive.value = true
    clearTimeout(linger)
    linger = setTimeout(() => (agentActive.value = false), active ? LINGER_MS * 3 : LINGER_MS)
  }

  const pageContext = async () => {
    const model = session.surface.value?.dataModel
    if (!model) throw new Error('there is no page yet')
    return Object.fromEntries(PAGE_PATHS.map(p => [p, model.get(`/${p}`)]))
  }

  onMounted(async () => {
    const mc = modelContextOf()
    if (!mc) return
    try {
      const specs = await $fetch<ToolSpec[]>('/api/a2ui/tools')
      if (ctl.signal.aborted) return
      await registerTools(mc, [PAGE_CONTEXT, ...specs], {
        run: (name, input) => name === PAGE_CONTEXT.name ? pageContext() : session.call(name, input),
        signal: ctl.signal,
        onActivity
      })
    } catch (err) {
      console.warn('[webmcp] the booking tools could not be registered', err)
    }
  })
  onBeforeUnmount(() => {
    ctl.abort()
    clearTimeout(linger)
  })

  return { agentActive: readonly(agentActive) }
}
