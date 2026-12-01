<script setup lang="ts">
import { computed } from 'vue'
import type { ComponentNode } from '@a2ui/web_core'
import type { A2uiComponentProps } from '../types'
import { weightStyle } from './layout'

const p = defineProps<A2uiComponentProps<{
  tabs?: Array<{ title?: string, child?: ComponentNode }>
  weight?: number
}>>()

// The items carry only labels: child nodes stay in props, so Vue does not
// wrap them in reactive proxies.
const items = computed(() => (p.props.tabs ?? []).map((tab, i) => ({ label: tab.title ?? '', value: String(i) })))
const childOf = (value: unknown) => p.props.tabs?.[Number(value)]?.child
</script>

<template>
  <UTabs
    v-bind="a11y"
    :items="items"
    variant="link"
    :style="weightStyle(p.props.weight)"
  >
    <template #content="{ item }">
      <component
        :is="buildChild(childOf(item.value)!)"
        v-if="childOf(item.value)"
      />
    </template>
  </UTabs>
</template>
