<script setup lang="ts">
import type { NodeAction } from '@a2ui/web_core'
import type { QuoteView } from '#shared/hotel/page-data'
import type { A2uiComponentProps } from '../types'
import { humanize, useHotelMeta } from './meta'
import { runAction } from './run-action'

// One all-in total (taxes included, no fees added later).
const p = defineProps<A2uiComponentProps<{ quote?: QuoteView, action?: NodeAction }>>()
const { t, money } = useHotelMeta()
</script>

<template>
  <UCard
    v-if="p.props.quote"
    v-bind="a11y"
  >
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <p class="font-semibold">
          {{ p.props.quote.roomName }} · {{ p.props.quote.ratePlanName }} · {{ humanize(p.props.quote.board) }}
        </p>
        <p class="text-sm text-muted">
          {{ !p.props.quote.freeCancellation
            ? t('nonRefundable')
            : p.props.quote.freeCancellationHours
              ? t('freeCancel', { h: p.props.quote.freeCancellationHours })
              : t('freeCancellation') }}
        </p>
      </div>
      <div class="text-end">
        <p class="text-2xl font-bold">
          {{ money(p.props.quote.totalCents) }}
        </p>
        <p class="text-sm text-muted">
          {{ t('totalIncl', { n: p.props.quote.nights }) }}
        </p>
      </div>
      <UButton
        v-if="p.props.action"
        size="lg"
        trailing-icon="i-lucide-arrow-right"
        :label="t('continue')"
        @click="runAction(p.props.action, node)"
      />
    </div>
  </UCard>
</template>
