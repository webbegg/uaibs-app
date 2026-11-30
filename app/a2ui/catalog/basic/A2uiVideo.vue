<script setup lang="ts">
import { computed } from 'vue'
import type { A2uiComponentProps } from '../types'
import { weightStyle } from './layout'
import { mediaUrl } from './media'

const p = defineProps<A2uiComponentProps<{ url?: string, posterUrl?: string, weight?: number }>>()

const src = computed(() => mediaUrl(p.props.url))
const poster = computed(() => mediaUrl(p.props.posterUrl))
</script>

<template>
  <!-- Plays only when the visitor asks: no autoplay. -->
  <video
    v-if="src"
    v-bind="a11y"
    :src="src"
    :poster="poster"
    controls
    playsinline
    preload="metadata"
    class="w-full rounded-lg bg-inverted"
    :style="weightStyle(p.props.weight)"
  />
</template>
