<script setup lang="ts">
import { sanitizeMediaUrl, type NodeAction } from '@a2ui/web_core'
import type { RoomView } from '#shared/hotel/page-data'
import type { A2uiComponentProps } from '../types'
import { useHotelMeta } from './meta'
import { clickable } from './clickable'

const p = defineProps<A2uiComponentProps<{ room?: RoomView, pitch?: string, action?: NodeAction }>>()
const { t, money } = useHotelMeta()
const photo = computed(() => {
  const first = p.props.room?.photos[0]
  const src = sanitizeMediaUrl(first?.url)
  return first && src ? { src, alt: first.alt } : undefined
})
</script>

<template>
  <UPageCard
    v-if="p.props.room"
    v-bind="{ ...a11y, ...clickable(p.props.action, node) }"
    :title="p.props.room.name"
    :description="p.props.pitch"
    variant="outline"
    class="h-full"
  >
    <template
      v-if="photo"
      #header
    >
      <img
        :src="photo.src"
        :alt="photo.alt"
        class="aspect-video w-full rounded-md object-cover"
        loading="lazy"
      >
    </template>
    <template #footer>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex gap-2">
          <UBadge
            color="neutral"
            variant="soft"
            icon="i-lucide-users"
            :label="t('upTo', { n: p.props.room.maxOccupancy })"
          />
          <UBadge
            v-if="p.props.room.adultsOnly"
            color="neutral"
            variant="soft"
            :label="t('adultsOnly')"
          />
        </div>
        <p
          v-if="p.props.room.fromTotal"
          class="font-semibold"
        >
          {{ t('fromTotal', { price: money(p.props.room.fromTotal.amountCents), n: p.props.room.fromTotal.nights }) }}
        </p>
      </div>
    </template>
  </UPageCard>
</template>
