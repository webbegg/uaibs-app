<script setup lang="ts">
import { computed } from 'vue'
import type { A2uiComponentProps } from '../types'
import { weightStyle } from './layout'
import { imageClass, mediaUrl } from './media'

const p = defineProps<A2uiComponentProps<{
  url?: string
  description?: string
  fit?: string
  variant?: string
  weight?: number
}>>()

const src = computed(() => mediaUrl(p.props.url))
</script>

<template>
  <img
    v-if="src"
    v-bind="a11y"
    :src="src"
    :alt="p.props.description ?? ''"
    loading="lazy"
    decoding="async"
    referrerpolicy="no-referrer"
    :class="imageClass(p.props.variant, p.props.fit)"
    :style="weightStyle(p.props.weight)"
  >
</template>
