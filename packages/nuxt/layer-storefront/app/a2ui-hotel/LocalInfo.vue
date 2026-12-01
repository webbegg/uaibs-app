<script setup lang="ts">
import type { WeatherView } from '@uai/storefront/page-data'
import type { A2uiComponentProps } from '#a2ui/catalog/types'
import { useHotelMeta } from './meta'

const p = defineProps<A2uiComponentProps<{ title?: string, weather?: WeatherView, note?: string }>>()
const { t, date } = useHotelMeta()

const ICON = { sunny: 'i-lucide-sun', cloudy: 'i-lucide-cloud', rain: 'i-lucide-cloud-rain' } as const
</script>

<template>
  <UCard
    v-if="p.props.weather"
    v-bind="a11y"
  >
    <div class="flex items-center gap-4">
      <UIcon
        :name="ICON[p.props.weather.condition]"
        class="size-10 text-primary shrink-0"
      />
      <div>
        <h2 class="font-semibold">
          {{ p.props.title ?? t('weatherIn', { city: p.props.weather.city }) }}
        </h2>
        <p class="text-muted">
          {{ date(p.props.weather.date) }} · {{ t(p.props.weather.condition) }} · {{ p.props.weather.tempC }} °C
        </p>
        <p
          v-if="p.props.note"
          class="mt-1"
        >
          {{ p.props.note }}
        </p>
      </div>
    </div>
  </UCard>
</template>
