<script setup lang="ts">
import type { NodeAction } from '@a2ui/web_core'
import type { A2uiComponentProps } from '../types'
import { useHotelMeta } from './meta'
import { runAction } from './run-action'

// Required AI-personalisation notice. The title is fixed text, and the
// signals come from server data, so the model can't hide or reword them.
const p = defineProps<A2uiComponentProps<{ signals?: string[], optOut?: NodeAction }>>()
const { t } = useHotelMeta()
</script>

<template>
  <UAlert
    v-bind="a11y"
    color="neutral"
    variant="subtle"
    icon="i-lucide-sparkles"
    :title="t('aiNotice')"
    :actions="p.props.optOut ? [{ label: t('optOut'), color: 'neutral', variant: 'link', onClick: () => runAction(p.props.optOut, node) }] : undefined"
  >
    <template
      v-if="p.props.signals?.length"
      #description
    >
      <span class="font-medium">{{ t('whyYouSee') }}:</span>
      {{ p.props.signals.join(' · ') }}
    </template>
  </UAlert>
</template>
