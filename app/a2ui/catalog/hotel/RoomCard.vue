<script setup lang="ts">
import type { NodeAction } from '@a2ui/web_core'
import type { RoomView } from '#shared/hotel/page-data'
import type { A2uiComponentProps } from '../types'
import { useHotelMeta } from './meta'
import { runAction } from './run-action'

const p = defineProps<A2uiComponentProps<{ room?: RoomView, pitch?: string, action?: NodeAction }>>()
const { t, money } = useHotelMeta()
</script>

<template>
  <UPageCard
    v-if="p.props.room"
    v-bind="a11y"
    :title="p.props.room.name"
    :description="p.props.pitch"
    variant="outline"
    class="h-full"
    :class="p.props.action ? 'cursor-pointer' : undefined"
    @click="runAction(p.props.action, node)"
  >
    <template
      v-if="p.props.room.photos[0]"
      #header
    >
      <img
        :src="p.props.room.photos[0].url"
        :alt="p.props.room.photos[0].alt"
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
