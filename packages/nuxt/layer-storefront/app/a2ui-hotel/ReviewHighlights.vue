<script setup lang="ts">
import type { ReviewView } from '@uai/storefront/page-data'
import type { A2uiComponentProps } from '#a2ui/catalog/types'
import { useHotelMeta } from './meta'

// Reviews are third-party text: rendered as plain text, never as HTML.
const p = defineProps<A2uiComponentProps<{ title?: string, reviews?: ReviewView[] }>>()
const { t, date } = useHotelMeta()
</script>

<template>
  <section
    v-if="p.props.reviews?.length"
    v-bind="a11y"
    class="flex flex-col gap-4"
  >
    <h2 class="text-2xl font-semibold">
      {{ p.props.title ?? t('reviews') }}
    </h2>
    <div class="grid gap-4 md:grid-cols-3">
      <UCard
        v-for="r in p.props.reviews"
        :key="r.id"
      >
        <div
          class="flex gap-0.5 text-primary"
          :aria-label="`${r.rating}/5`"
        >
          <UIcon
            v-for="n in 5"
            :key="n"
            :name="n <= r.rating ? 'i-lucide-star' : 'i-lucide-star-off'"
            class="size-4"
          />
        </div>
        <blockquote class="mt-3">
          “{{ r.text }}”
        </blockquote>
        <p class="mt-3 text-sm text-muted">
          {{ r.author }} ({{ r.country }}) · {{ date(r.date) }} · {{ r.source }}
        </p>
      </UCard>
    </div>
  </section>
</template>
