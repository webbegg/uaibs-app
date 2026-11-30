<script setup lang="ts">
import { A2uiSurface } from '~/a2ui'

// Demo page: the hand-written hotel page for the persona picked in the
// header. Search and Book go to the real action endpoint; page events
// (scroll, continue, opt-out) are only shown as toasts.
// Demo only, like its API: not found when the persona switcher is off.
if (!useRuntimeConfig().public.personaSwitcher) {
  throw createError({ statusCode: 404, statusMessage: 'Page not found', fatal: true })
}

const toast = useToast()
const { data, error } = await useFetch('/api/dev/page', { query: usePersonaQuery() })
const session = usePageSession((action) => {
  toast.add({ title: `Action: ${action.name}`, description: JSON.stringify(action.context), icon: 'i-lucide-zap' })
})
if (data.value) session.show(data.value.messages)
</script>

<template>
  <UContainer class="py-8">
    <A2uiSurface
      v-if="session.surface.value"
      :surface="session.surface.value"
    />
    <UAlert
      v-else-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="The demo page could not be loaded."
      :description="error.message"
    />
  </UContainer>
</template>
