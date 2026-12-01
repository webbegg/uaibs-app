<script setup lang="ts">
import { MessageProcessor, type ActionPayload } from '@a2ui/web_core'
import { A2uiSurface } from '#a2ui'
import { nuxtUiBasicCatalog } from '#a2ui/catalog/basic'
import eventDetail from '../../a2ui/examples/event-detail.json'
import movieCard from '../../a2ui/examples/movie-card.json'
import recipeCard from '../../a2ui/examples/recipe-card.json'

// Dev-only spike page: renders the A2UI v1.0 event-detail example with the
// Nuxt UI basic catalog and answers its actions with a mock agent.
if (!import.meta.dev) {
  throw createError({ statusCode: 404, statusMessage: 'Not found' })
}

const SURFACE_ID = 'gallery-event-detail'
const actions = ref<ActionPayload[]>([])

const processor = new MessageProcessor([nuxtUiBasicCatalog], (action) => {
  actions.value = [action, ...actions.value]
  // Mock agent: answer the action with a data-model update.
  const reply = action.name === 'accept' ? 'Accepted' : 'Declined'
  processor.processMessages([{
    version: '1.0',
    updateDataModel: { surfaceId: SURFACE_ID, path: '/title', value: `${reply}: Product Launch Meeting` }
  }] as never)
})
processor.processMessages(eventDetail.messages as never)
const surface = processor.getSurface(SURFACE_ID)!

// More upstream examples, for Image, Video, Modal and Tabs (no agent).
const gallery = [movieCard, recipeCard].map((example) => {
  const examples = new MessageProcessor([nuxtUiBasicCatalog], () => {})
  examples.processMessages(example.messages as never)
  const id = (example.messages[0] as { createSurface: { surfaceId: string } }).createSurface.surfaceId
  return { name: example.name, surface: examples.getSurface(id)! }
})
</script>

<template>
  <UContainer class="py-10">
    <UPageHeader
      title="A2UI spike"
      description="A2UI v1.0 event-detail example rendered with the Nuxt UI basic catalog. Buttons go to a mock agent that updates the data model."
    />
    <div class="mt-8 grid gap-8 lg:grid-cols-2">
      <ClientOnly>
        <A2uiSurface :surface="surface" />
      </ClientOnly>
      <UCard>
        <template #header>
          <h2 class="font-semibold">
            Actions sent to the agent
          </h2>
        </template>
        <p
          v-if="!actions.length"
          class="text-sm text-muted"
        >
          Click Accept or Decline.
        </p>
        <pre
          v-for="a in actions"
          :key="a.timestamp"
          class="text-xs"
        >{{ JSON.stringify({ name: a.name, sourceComponentId: a.sourceComponentId, context: a.context }) }}</pre>
      </UCard>
    </div>
    <div class="mt-8 grid gap-8 lg:grid-cols-2">
      <section
        v-for="g in gallery"
        :key="g.name"
      >
        <h2 class="mb-3 font-semibold">
          {{ g.name }}
        </h2>
        <ClientOnly>
          <A2uiSurface :surface="g.surface" />
        </ClientOnly>
      </section>
    </div>
  </UContainer>
</template>
