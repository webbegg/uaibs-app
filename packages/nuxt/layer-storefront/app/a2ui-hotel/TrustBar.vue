<script setup lang="ts">
import type { A2uiComponentProps } from '#a2ui/catalog/types'
import { useHotelMeta } from './meta'

const p = defineProps<A2uiComponentProps<{
  badges?: Array<'bestPrice' | 'securePayment' | 'directSupport'>
  freeCancellation?: boolean
}>>()
const { t } = useHotelMeta()

const ICONS = { bestPrice: 'i-lucide-badge-check', securePayment: 'i-lucide-lock', directSupport: 'i-lucide-headset', freeCancellation: 'i-lucide-calendar-x' } as const
const shown = computed(() => [
  ...(p.props.badges ?? []),
  // Only when the bound rate data says so.
  ...(p.props.freeCancellation === true ? ['freeCancellation' as const] : [])
])
</script>

<template>
  <ul
    v-bind="a11y"
    class="flex flex-wrap justify-center gap-x-8 gap-y-3 py-4 text-sm text-muted"
  >
    <li
      v-for="b in shown"
      :key="b"
      class="flex items-center gap-2"
    >
      <UIcon
        :name="ICONS[b]"
        class="size-5 text-primary"
      />
      {{ t(b) }}
    </li>
  </ul>
</template>
