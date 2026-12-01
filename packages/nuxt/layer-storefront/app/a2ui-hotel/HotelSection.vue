<script setup lang="ts">
import type { ComponentNode } from '@a2ui/web_core'
import type { A2uiComponentProps } from '#a2ui/catalog/types'

// Shared by OfferGrid, RoomList and ExperienceGrid: a titled grid of cards.
// Room cards are wide (photo beside facts, rates below), one per row.
const p = defineProps<A2uiComponentProps<{ title?: string, children?: ComponentNode[] }>>()

const COLUMNS: Record<string, string> = {
  OfferGrid: 'sm:grid-cols-2 lg:grid-cols-3',
  RoomList: 'grid-cols-1 gap-5',
  ExperienceGrid: 'sm:grid-cols-2 lg:grid-cols-4'
}
</script>

<template>
  <section
    v-bind="a11y"
    class="flex flex-col gap-4"
  >
    <h2
      v-if="p.props.title"
      class="text-xl font-semibold text-highlighted"
    >
      {{ p.props.title }}
    </h2>
    <div
      class="grid gap-4"
      :class="COLUMNS[node.type]"
    >
      <component
        :is="buildChild(child)"
        v-for="child in p.props.children ?? []"
        :key="child.instanceId"
      />
    </div>
  </section>
</template>
