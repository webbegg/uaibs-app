<script setup lang="ts">
import type { ComponentNode } from '@a2ui/web_core'
import type { A2uiComponentProps } from '../types'
import { alignClass, weightStyle } from './layout'

// Template children are already expanded by web_core, one node per item.
const p = defineProps<A2uiComponentProps<{ children?: ComponentNode[], direction?: 'vertical' | 'horizontal', align?: string, weight?: number }>>()
</script>

<template>
  <div
    v-bind="a11y"
    role="list"
    class="flex gap-3"
    :class="[p.props.direction === 'horizontal' ? 'flex-row overflow-x-auto' : 'flex-col', alignClass(p.props.align)]"
    :style="weightStyle(p.props.weight)"
  >
    <component
      :is="buildChild(child)"
      v-for="child in p.props.children ?? []"
      :key="child.instanceId"
      role="listitem"
    />
  </div>
</template>
