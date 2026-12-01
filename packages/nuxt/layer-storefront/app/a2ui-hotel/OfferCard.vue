<script setup lang="ts">
import type { NodeAction } from '@a2ui/web_core'
import type { OfferView } from '@uai/storefront/page-data'
import type { A2uiComponentProps } from '#a2ui/catalog/types'
import { humanize, useHotelMeta } from './meta'
import { clickable } from './clickable'

const p = defineProps<A2uiComponentProps<{ offer?: OfferView, pitch?: string, action?: NodeAction }>>()
const { t, date } = useHotelMeta()
</script>

<template>
  <UPageCard
    v-if="p.props.offer"
    v-bind="{ ...a11y, ...clickable(p.props.action, node) }"
    :title="p.props.offer.name"
    :description="p.props.pitch"
    variant="outline"
    class="h-full"
  >
    <template #leading>
      <div class="flex flex-wrap gap-2">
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
