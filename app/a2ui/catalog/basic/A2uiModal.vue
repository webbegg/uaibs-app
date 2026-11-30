<script setup lang="ts">
import { ref, useId } from 'vue'
import type { ComponentNode } from '@a2ui/web_core'
import type { A2uiComponentProps } from '../types'
import { weightStyle } from './layout'

const p = defineProps<A2uiComponentProps<{ trigger?: ComponentNode, content?: ComponentNode, weight?: number }>>()

const open = ref(false)
const contentId = `a2ui-modal-${useId()}`
// Attributes fall through to the dialog element; the prop's type lists only props.
const contentAttrs: Record<string, unknown> = { id: contentId }
</script>

<template>
  <!--
    The trigger (e.g. a Button) opens the dialog; its own action still runs.
    The dialog is portalled to the body so it stacks above the page;
    aria-owns keeps it this node's child in the accessibility and surface trees.
  -->
  <div
    class="contents"
    :style="weightStyle(p.props.weight)"
    :aria-owns="open ? contentId : undefined"
  >
    <UModal
      v-model:open="open"
      :content="contentAttrs"
      :title="a11y['aria-label']"
      :ui="{ header: a11y['aria-label'] ? undefined : 'sr-only' }"
    >
      <component
        :is="buildChild(p.props.trigger)"
        v-if="p.props.trigger"
      />
      <template #body>
        <component
          :is="buildChild(p.props.content)"
          v-if="p.props.content"
        />
      </template>
    </UModal>
  </div>
</template>
