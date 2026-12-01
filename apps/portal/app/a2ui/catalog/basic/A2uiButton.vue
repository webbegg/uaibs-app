<script setup lang="ts">
import { computed } from 'vue'
import type { ComponentNode, NodeAction } from '@a2ui/web_core'
import type { A2uiComponentProps } from '../types'
import { weightStyle } from './layout'

const p = defineProps<A2uiComponentProps<{
  child?: ComponentNode
  variant?: 'default' | 'primary' | 'borderless'
  action?: NodeAction
  isValid?: boolean
  weight?: number
}>>()

const look = computed(() => {
  switch (p.props.variant) {
    case 'primary': return { color: 'primary', variant: 'solid' } as const
    case 'borderless': return { color: 'neutral', variant: 'ghost' } as const
    default: return { color: 'neutral', variant: 'outline' } as const
  }
})

// The action runs synchronously in the click handler, so functions that
// need user activation (openUrl) see the gesture. A failed action (bad
// context, throwing function) is logged, not left as an unhandled rejection.
function onClick() {
  const report = (err: unknown) => console.error(`[a2ui] action of "${p.node.componentId}" failed`, err)
  try {
    void Promise.resolve(p.props.action?.()).catch(report)
  } catch (err) {
    report(err)
  }
}
</script>

<template>
  <UButton
    v-bind="a11y"
    :color="look.color"
    :variant="look.variant"
    :disabled="p.props.isValid === false"
    :style="weightStyle(p.props.weight)"
    @click="onClick"
  >
    <component
      :is="buildChild(p.props.child)"
      v-if="p.props.child"
    />
  </UButton>
</template>
