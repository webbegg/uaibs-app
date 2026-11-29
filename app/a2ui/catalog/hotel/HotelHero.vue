<script setup lang="ts">
import { sanitizeMediaUrl, type ComponentNode } from '@a2ui/web_core'
import type { AssetView } from '#shared/hotel/page-data'
import type { A2uiComponentProps } from '../types'

const p = defineProps<A2uiComponentProps<{
  headline: string
  subhead?: string
  hotel?: { name: string, city: string }
  asset?: AssetView
  mood?: 'sunny' | 'calm' | 'cosy' | 'lively'
  cta?: ComponentNode
}>>()

// Only http(s) and data URLs reach <img src>, as in the basic Image component.
const src = computed(() => sanitizeMediaUrl(p.props.asset?.url))

const OVERLAY: Record<string, string> = {
  sunny: 'from-black/50 via-black/10 to-transparent',
  calm: 'from-black/60 via-black/30 to-black/10',
  cosy: 'from-black/70 via-black/30 to-transparent',
  lively: 'from-black/60 via-transparent to-transparent'
}
</script>

<template>
  <section
    v-bind="a11y"
    class="relative overflow-hidden rounded-xl min-h-80 flex items-end bg-elevated"
  >
    <img
      v-if="src"
      :src="src"
      :alt="p.props.asset?.alt"
      class="absolute inset-0 size-full object-cover"
      loading="eager"
    >
    <div
      class="absolute inset-0 bg-linear-to-t"
      :class="OVERLAY[p.props.mood ?? 'calm'] ?? OVERLAY.calm"
    />
    <div class="relative p-6 sm:p-10 flex flex-col gap-3 text-white max-w-2xl">
      <p
        v-if="p.props.hotel"
        class="text-sm font-medium uppercase tracking-wide text-white/80"
      >
        {{ p.props.hotel.name }} · {{ p.props.hotel.city }}
      </p>
      <h1 class="text-3xl sm:text-4xl font-bold text-balance">
        {{ p.props.headline }}
      </h1>
      <p
        v-if="p.props.subhead"
        class="text-lg text-white/90"
      >
        {{ p.props.subhead }}
      </p>
      <div
        v-if="p.props.cta"
        class="mt-2"
      >
        <component :is="buildChild(p.props.cta)" />
      </div>
    </div>
  </section>
</template>
