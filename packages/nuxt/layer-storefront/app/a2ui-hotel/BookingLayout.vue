<script setup lang="ts">
import type { ComponentNode } from '@a2ui/web_core'
import type { A2uiComponentProps } from '#a2ui/catalog/types'

// Two columns on wide screens: the sections, and a sticky side panel with
// the reservation summary. One column (panel after the sections) on small
// screens.
const p = defineProps<A2uiComponentProps<{ main?: ComponentNode[], aside?: ComponentNode[] }>>()
const hasAside = computed(() => (p.props.aside ?? []).length > 0)
</script>

<template>
  <div
    v-bind="a11y"
    class="grid items-start gap-6"
    :class="hasAside && 'lg:grid-cols-[minmax(0,1fr)_22rem]'"
  >
    <div
      data-slot="main"
      class="flex min-w-0 flex-col gap-8"
    >
      <component
        :is="buildChild(child)"
        v-for="child in p.props.main ?? []"
        :key="child.instanceId"
      />
    </div>
    <aside
      v-if="hasAside"
      data-dock-match
      class="flex flex-col gap-4 lg:sticky lg:top-20"
    >
      <component
        :is="buildChild(child)"
        v-for="child in p.props.aside ?? []"
        :key="child.instanceId"
      />
    </aside>
  </div>
</template>
