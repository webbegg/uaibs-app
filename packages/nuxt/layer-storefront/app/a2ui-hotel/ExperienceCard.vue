<script setup lang="ts">
import type { ExperienceView } from '@uai/storefront/page-data'
import type { A2uiComponentProps } from '#a2ui/catalog/types'
import { useHotelMeta } from './meta'

const p = defineProps<A2uiComponentProps<{ experience?: ExperienceView, pitch?: string }>>()
const { t, money } = useHotelMeta()
</script>

<template>
  <UPageCard
    v-if="p.props.experience"
    v-bind="a11y"
    :title="p.props.experience.name"
    :description="p.props.pitch"
    icon="i-lucide-sparkles"
    variant="subtle"
    class="h-full"
  >
    <template #footer>
      <p class="text-sm text-muted">
        {{ t('minutes', { n: p.props.experience.durationMin }) }}<template v-if="p.props.experience.price">
          · {{ money(p.props.experience.price.amountCents) }}
        </template>
      </p>
    </template>
  </UPageCard>
</template>
