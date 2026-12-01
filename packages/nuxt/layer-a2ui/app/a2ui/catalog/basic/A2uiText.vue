<script setup lang="ts">
import { computed } from 'vue'
import type { A2uiComponentProps } from '../types'
import { weightStyle } from './layout'

// Basic `Text` carries Markdown. This renders headings (`#`..`#####`) and
// plain paragraphs; inline Markdown is not rendered yet.
const p = defineProps<A2uiComponentProps<{ text?: string, variant?: 'caption' | 'body', weight?: number }>>()

const HEADING_CLASS = ['text-2xl font-bold', 'text-xl font-semibold', 'text-lg font-semibold', 'font-semibold', 'font-semibold'] as const

const parsed = computed(() => {
  const text = String(p.props.text ?? '')
  const match = /^(#{1,5})\s+(.*)$/s.exec(text)
  if (!match) return { tag: 'p', text, level: 0 }
  const level = match[1]!.length
  return { tag: `h${level}`, text: match[2]!, level }
})
</script>

<template>
  <component
    :is="parsed.tag"
    v-bind="a11y"
    :class="[
      parsed.level ? HEADING_CLASS[parsed.level - 1] : undefined,
      p.props.variant === 'caption' ? 'text-sm text-muted' : undefined
    ]"
    :style="weightStyle(p.props.weight)"
  >
    {{ parsed.text }}
  </component>
</template>
