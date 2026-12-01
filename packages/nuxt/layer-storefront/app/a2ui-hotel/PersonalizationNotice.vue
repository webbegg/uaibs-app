<script setup lang="ts">
import { inject } from 'vue'
import type { NodeAction } from '@a2ui/web_core'
import { A2uiSurfaceKey } from '#a2ui/surface/context'
import type { A2uiComponentProps } from '#a2ui/catalog/types'
import { useHotelMeta } from './meta'
import { runAction } from './run-action'

// Personalisation notice. The title is fixed text and the signals come from
// server data, so the model can't hide or reword them. Whether the page was
// composed with AI is read from `/personalization/ai`, which only the server
// sets: composed pages say so and offer the standard page; the standard page
// only says why it shows what it shows (and nothing without signals).
const p = defineProps<A2uiComponentProps<{ signals?: string[], optOut?: NodeAction }>>()
const { t } = useHotelMeta()
const ctx = inject(A2uiSurfaceKey, undefined)
const ai = ctx?.surface.dataModel.get('/personalization/ai') === true
</script>

<template>
  <UAlert
    v-if="ai || p.props.signals?.length"
    v-bind="a11y"
    color="neutral"
    variant="subtle"
    :icon="ai ? 'i-lucide-sparkles' : 'i-lucide-info'"
    :title="ai ? t('aiNotice') : t('ruleNotice')"
    :actions="ai && p.props.optOut ? [{ label: t('optOut'), color: 'neutral', variant: 'link', onClick: () => runAction(p.props.optOut, node) }] : undefined"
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
