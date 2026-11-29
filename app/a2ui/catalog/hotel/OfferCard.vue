<script setup lang="ts">
import type { NodeAction } from '@a2ui/web_core'
import type { OfferView } from '#shared/hotel/page-data'
import type { A2uiComponentProps } from '../types'
import { humanize, useHotelMeta } from './meta'
import { runAction } from './run-action'

const p = defineProps<A2uiComponentProps<{ offer?: OfferView, pitch?: string, action?: NodeAction }>>()
const { t, date } = useHotelMeta()
</script>

<template>
  <UPageCard
    v-if="p.props.offer"
    v-bind="a11y"
    :title="p.props.offer.name"
    :description="p.props.pitch"
    variant="outline"
    class="h-full"
    :class="p.props.action ? 'cursor-pointer' : undefined"
    @click="runAction(p.props.action, node)"
  >
    <template #leading>
      <div class="flex flex-wrap gap-2">
        <UBadge
          v-if="p.props.offer.discountPct"
          color="primary"
          :label="`−${p.props.offer.discountPct}%`"
        />
        <UBadge
          v-for="item in p.props.offer.includes"
          :key="item"
          color="neutral"
          variant="soft"
          :label="humanize(item)"
        />
      </div>
    </template>
    <template #footer>
      <p class="text-sm text-muted">
        {{ t('validUntil', { date: date(p.props.offer.validTo) }) }} · {{ t('minNights', { n: p.props.offer.minNights }) }}
      </p>
    </template>
  </UPageCard>
</template>
