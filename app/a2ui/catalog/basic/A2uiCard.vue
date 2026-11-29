<script setup lang="ts">
import type { ComponentNode } from '@a2ui/web_core'
import type { A2uiComponentProps } from '../types'
import { weightStyle } from './layout'

const p = defineProps<A2uiComponentProps<{ child?: ComponentNode, weight?: number }>>()
</script>

<template>
  <UCard
    v-bind="a11y"
    :style="weightStyle(p.props.weight)"
  >
    <component
      :is="buildChild(p.props.child)"
      v-if="p.props.child"
    />
  </UCard>
</template>
