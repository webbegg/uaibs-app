<script setup lang="ts">
import { computed } from 'vue'
import type { A2uiComponentProps } from '../types'
import { BASIC_ICONS, FALLBACK_ICON } from './icons'
import { weightStyle } from './layout'

const p = defineProps<A2uiComponentProps<{ name?: string | { svgPath?: string }, weight?: number }>>()

const svgPath = computed(() => typeof p.props.name === 'object' ? p.props.name?.svgPath : undefined)
const iconName = computed(() => typeof p.props.name === 'string' ? (BASIC_ICONS[p.props.name] ?? FALLBACK_ICON) : FALLBACK_ICON)
</script>

<template>
  <svg
    v-if="svgPath"
    v-bind="a11y"
    viewBox="0 0 24 24"
    class="size-5 fill-current"
    :style="weightStyle(p.props.weight)"
  ><path :d="svgPath" /></svg>
  <UIcon
    v-else
    v-bind="a11y"
    :name="iconName"
    class="size-5 shrink-0"
    :style="weightStyle(p.props.weight)"
  />
</template>
