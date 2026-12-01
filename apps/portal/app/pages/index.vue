<script setup lang="ts">
import type { ActionPayload } from '@a2ui/web_core'
import type { QuoteView } from '@uai/storefront/page-data'
import { A2uiSurface } from '~/a2ui'
import { createHotelMeta } from '~/a2ui/catalog/hotel/meta'
import { useWebMcp } from '~/composables/useWebMcp'

// The booking page. The server renders the standard page for this visitor
// (no model call, so it is fast); in the browser the composed page streams
// in and replaces it, unless the visitor has already started using the page.

const persona = usePersonaQuery()
const handoff = useBookingHandoff()
const { data, error } = await useFetch('/api/a2ui/page', { query: persona })
const session = usePageSession(onClientAction)
if (data.value) session.show(data.value.messages)

const pageMeta = () => session.surface.value?.dataModel.get('/meta') as { locale: string, currency: string } | undefined

// The visitor's own browser agent can use the page too (WebMCP). It may
// start a booking only once the visitor confirms it here, with a click.
// shallowRef: the request is compared by identity, a reactive proxy would never match.
const agentBooking = shallowRef<{ quote: QuoteView, answer: (confirmed: boolean) => void }>()
const { agentActive } = useWebMcp(session, {
  startBooking: quote => new Promise((resolve, reject) => {
    // Never swap the quote under the visitor's cursor: one request at a time.
    if (agentBooking.value) return reject(new Error('the visitor is already confirming a booking'))
    const request = {
      quote,
      answer: (confirmed: boolean) => {
        if (agentBooking.value !== request) return
        agentBooking.value = undefined
        resolve(confirmed)
        if (confirmed) beginBooking(quote)
      }
    }
    agentBooking.value = request
  })
})
onBeforeUnmount(() => agentBooking.value?.answer(false))
const agentMeta = computed(() => createHotelMeta(pageMeta()?.locale))
const agentLabel = computed(() => agentMeta.value.t('agentActive'))
// What the agent changed last stays undoable until the visitor or a newer action moves on.
const agentChange = session.agentChange
// Undo means "not what my agent did": it also declines the booking the agent
// is waiting on, so the dialog never shows a quote the page no longer has.
// The pill can still be clicked while it fades out: later clicks do nothing.
function undoAgentChange() {
  if (!agentChange.value?.undo()) return
  agentBooking.value?.answer(false)
}

function beginBooking(quote: QuoteView) {
  handoff.value = { quote, ...pageMeta()! }
  return navigateTo('/booking')
}

let stream: EventSource | undefined
const closeStream = () => {
  stream?.close()
  stream = undefined
}

// Scrolling counts as using the page: a swap would move content under the reader.
const markInteracted = () => session.markInteracted()
onMounted(() => window.addEventListener('scroll', markInteracted, { once: true, passive: true }))
onBeforeUnmount(() => window.removeEventListener('scroll', markInteracted))

onMounted(() => {
  if (!data.value) return
  const query = persona.value.persona ? `?${new URLSearchParams({ persona: persona.value.persona })}` : ''
  stream = new EventSource(`/api/a2ui/stream${query}`)
  stream.addEventListener('a2ui', (event) => {
    const page = JSON.parse(event.data) as { messages: unknown[], source: 'model' | 'fallback' }
    if (page.source !== 'model') return
    try {
      session.offer(page.messages)
    } catch (err) {
      console.error('[page] composed page could not be shown', err)
    }
  })
  stream.addEventListener('done', closeStream)
  // A dropped stream is not retried: the standard page is already a full page.
  stream.addEventListener('error', closeStream)
})
onBeforeUnmount(closeStream)

function scrollToSection(id: string) {
  document.querySelector(`[data-a2ui-id="${CSS.escape(id)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function onClientAction(action: ActionPayload) {
  switch (action.name) {
    case 'scrollTo':
      return scrollToSection(String(action.context.section ?? ''))
    case 'viewOffer':
      // Offers apply to the rooms below; there is no offer page yet.
      return scrollToSection('rooms')
    case 'startBooking':
      return beginBooking(action.context.quote as QuoteView)
  }
}
</script>

<template>
  <UContainer class="py-6">
    <div
      v-if="session.surface.value"
      @pointerdown="session.markInteracted()"
      @keydown="session.markInteracted()"
    >
      <A2uiSurface :surface="session.surface.value" />
    </div>
    <UAlert
      v-else-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="The page could not be loaded."
      :actions="[{ label: 'Try again', color: 'neutral', variant: 'outline', onClick: () => reloadNuxtApp() }]"
    />
    <AgentBookingConfirm
      :quote="agentBooking?.quote"
      :locale="pageMeta()?.locale"
      :currency="pageMeta()?.currency"
      @answer="confirmed => agentBooking?.answer(confirmed)"
    />
    <div
      role="status"
      aria-live="polite"
      class="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-wrap items-center justify-center gap-2"
    >
      <Transition
        enter-from-class="opacity-0 translate-y-2"
        leave-to-class="opacity-0 translate-y-2"
        enter-active-class="transition duration-200"
        leave-active-class="transition duration-200"
      >
        <UBadge
          v-if="agentActive"
          data-part="agent-active"
          color="primary"
          variant="solid"
          size="lg"
          icon="i-lucide-bot"
          :label="agentLabel"
          class="rounded-full px-3 py-1.5 shadow-lg"
        />
      </Transition>
      <Transition
        enter-from-class="opacity-0 translate-y-2"
        leave-to-class="opacity-0 translate-y-2"
        enter-active-class="transition duration-200"
        leave-active-class="transition duration-200"
      >
        <div
          v-if="agentChange"
          data-part="agent-change"
          class="pointer-events-auto flex items-center gap-2 rounded-full bg-inverted py-1 ps-3 pe-1 text-sm text-inverted shadow-lg"
        >
          <UIcon
            name="i-lucide-bot"
            class="size-4"
          />
          {{ agentMeta.t('agentChanged') }}
          <UButton
            data-part="agent-undo"
            size="sm"
            color="neutral"
            variant="solid"
            icon="i-lucide-undo-2"
            class="rounded-full"
            :label="agentMeta.t('undo')"
            @click="undoAgentChange"
          />
        </div>
      </Transition>
    </div>
  </UContainer>
</template>
