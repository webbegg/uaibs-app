<script setup lang="ts">
import { MessageProcessor, type SurfaceModel } from '@a2ui/web_core'
import { A2uiSurface } from '~/a2ui'
import { hotelCatalog } from '~/a2ui/catalog/hotel'

// Demo page: the hand-written hotel page for the persona picked in the
// header. Actions are only shown as toasts until the composer exists (T7).
const toast = useToast()
const { data } = await useFetch('/api/dev/page', { query: usePersonaQuery() })

const surface = shallowRef<SurfaceModel>()
onMounted(() => {
  const processor = new MessageProcessor([hotelCatalog], (action) => {
    toast.add({ title: `Action: ${action.name}`, description: JSON.stringify(action.context), icon: 'i-lucide-zap' })
  })
  processor.processMessages((data.value?.messages ?? []) as never)
  surface.value = processor.getSurface('page')
})
</script>

<template>
  <UContainer class="py-8">
    <A2uiSurface
      v-if="surface"
      :surface="surface"
    />
  </UContainer>
</template>
