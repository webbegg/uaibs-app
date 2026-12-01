<script setup lang="ts">
import { sanitizeMediaUrl, type ComponentNode } from '@a2ui/web_core'
import type { AssetView } from '@uai/storefront/page-data'
import type { A2uiComponentProps } from '#a2ui/catalog/types'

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

// Real photos are often bright: every mood keeps the text side dark enough
// for white text (a bottom gradient plus a scrim behind the text column).
const OVERLAY: Record<string, string> = {
  sunny: 'from-black/75 via-black/30 to-black/5',
  calm: 'from-black/75 via-black/40 to-black/15',
  cosy: 'from-black/80 via-black/40 to-black/10',
  lively: 'from-black/75 via-black/20 to-transparent'
}
</script>

<template>
  <section
    v-bind="a11y"
    class="relative overflow-hidden rounded-xl min-h-96 flex items-end bg-elevated"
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
    <div class="absolute inset-y-0 start-0 w-full bg-linear-to-r from-black/45 via-black/15 to-transparent sm:w-2/3" />
    <div class="relative p-6 sm:p-10 flex flex-col gap-3 text-white max-w-2xl [text-shadow:0_1px_12px_rgb(0_0_0/0.35)]">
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
