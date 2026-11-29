<script setup lang="ts">
import type { A2uiComponentProps } from '../types'

const p = defineProps<A2uiComponentProps<{ axis?: 'horizontal' | 'vertical' }>>()
</script>

<template>
  <USeparator
    v-bind="a11y"
    :orientation="p.props.axis === 'vertical' ? 'vertical' : 'horizontal'"
  />
</template>
