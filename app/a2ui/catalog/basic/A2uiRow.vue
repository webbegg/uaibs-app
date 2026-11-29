<script setup lang="ts">
import type { ComponentNode } from '@a2ui/web_core'
import type { A2uiComponentProps } from '../types'
import { alignClass, justifyClass, weightStyle } from './layout'

const p = defineProps<A2uiComponentProps<{ children?: ComponentNode[], justify?: string, align?: string, weight?: number }>>()
</script>

<template>
  <div
    v-bind="a11y"
    class="flex flex-row flex-wrap gap-3"
    :class="[justifyClass(p.props.justify), alignClass(p.props.align)]"
    :style="weightStyle(p.props.weight)"
  >
    <component
      :is="buildChild(child)"
      v-for="child in p.props.children ?? []"
      :key="child.instanceId"
    />
  </div>
</template>
