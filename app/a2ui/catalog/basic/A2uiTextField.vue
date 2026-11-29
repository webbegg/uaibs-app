<script setup lang="ts">
import { computed } from 'vue'
import type { A2uiComponentProps } from '../types'
import { weightStyle } from './layout'

const p = defineProps<A2uiComponentProps<{
  label?: string
  value?: string
  setValue?: (value: string) => void
  placeholder?: string
  variant?: 'shortText' | 'longText' | 'number' | 'obscured'
  validationErrors?: string[]
  weight?: number
}>>()

const inputType = computed(() => p.props.variant === 'obscured' ? 'password' : p.props.variant === 'number' ? 'number' : 'text')
const error = computed(() => p.props.validationErrors?.[0])

function update(value: string | number | null | undefined) {
  p.props.setValue?.(value == null ? '' : String(value))
}
</script>

<template>
  <UFormField
    :label="p.props.label"
    :error="error"
    :style="weightStyle(p.props.weight)"
  >
    <UTextarea
      v-if="p.props.variant === 'longText'"
      v-bind="a11y"
      :model-value="p.props.value ?? ''"
      :placeholder="p.props.placeholder"
      class="w-full"
      @update:model-value="update"
    />
    <UInput
      v-else
      v-bind="a11y"
      :type="inputType"
      :model-value="p.props.value ?? ''"
      :placeholder="p.props.placeholder"
      class="w-full"
      @update:model-value="update"
    />
  </UFormField>
</template>
