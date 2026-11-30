<script setup lang="ts">
import type { ActionPayload } from '@a2ui/web_core'
import type { QuoteView } from '#shared/hotel/page-data'
import { A2uiSurface } from '~/a2ui'
import type { PageSession } from '~/a2ui/page/page-session'

// The booking page. The server renders the standard page for this visitor
// (no model call, so it is fast); in the browser the composed page streams
// in and replaces it, unless the visitor has already started using the page
// or chose the standard page earlier in this session.
const OPT_OUT_KEY = 'uaibs_standard_page'

const persona = usePersonaQuery()
const handoff = useBookingHandoff()
const { data, error } = await useFetch('/api/a2ui/page', { query: persona })
const session = usePageSession(onClientAction)
if (data.value) session.show(data.value.messages)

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
  if (!data.value || sessionStorage.getItem(OPT_OUT_KEY)) return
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

function onClientAction(action: ActionPayload, page: PageSession) {
  switch (action.name) {
    case 'scrollTo':
      return scrollToSection(String(action.context.section ?? ''))
    case 'viewOffer':
      // Offers apply to the rooms below; there is no offer page yet.
      return scrollToSection('rooms')
    case 'startBooking': {
      const meta = page.surface.value?.dataModel.get('/meta') as { locale: string, currency: string }
      handoff.value = { quote: action.context.quote as QuoteView, ...meta }
      return navigateTo('/booking')
    }
    case 'optOutPersonalization':
      sessionStorage.setItem(OPT_OUT_KEY, '1')
      closeStream()
      if (data.value) page.show(data.value.messages)
      return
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
  </UContainer>
</template>
