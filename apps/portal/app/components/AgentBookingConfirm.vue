<script setup lang="ts">
import type { QuoteView } from '@uai/storefront/page-data'
import { boardLabel, createHotelMeta } from '~/a2ui/catalog/hotel/meta'

// The visitor's agent asked to start a booking: the visitor confirms it with
// a real click, or declines. The quote was priced on the server.
const props = defineProps<{ quote?: QuoteView, locale?: string, currency?: string }>()
const emit = defineEmits<{ answer: [confirmed: boolean] }>()

const meta = computed(() => createHotelMeta(props.locale, props.currency))
</script>

<template>
  <UModal
    :open="!!quote"
    :title="meta.t('agentConfirmTitle')"
    @update:open="open => !open && emit('answer', false)"
  >
    <template #body>
      <div
        v-if="quote"
        data-part="agent-confirm"
        class="flex flex-col gap-1"
      >
        <p class="font-medium text-highlighted">
          {{ quote.roomName }}
        </p>
        <p class="text-sm text-muted">
          {{ quote.ratePlanName }} · {{ boardLabel(meta.t, quote.board) }}
        </p>
        <p class="text-sm text-muted">
          {{ meta.shortDate(quote.stay.checkIn) }} – {{ meta.shortDate(quote.stay.checkOut) }}
          · {{ meta.t('adultCount', { n: quote.stay.adults }) }}<template v-if="quote.stay.children.length">
            , {{ meta.t('childCount', { n: quote.stay.children.length }) }}
          </template>
        </p>
        <div class="mt-3 flex items-baseline justify-between border-t border-default pt-3">
          <span class="text-sm text-muted">{{ meta.t('totalIncl', { n: quote.nights }) }}</span>
          <span class="text-xl font-semibold text-highlighted">{{ meta.money(quote.totalCents) }}</span>
        </div>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="outline"
          :label="meta.t('cancel')"
          data-part="agent-decline"
          @click="emit('answer', false)"
        />
        <UButton
          trailing-icon="i-lucide-arrow-right"
          :label="meta.t('continue')"
          data-part="agent-confirm-button"
          @click="emit('answer', true)"
        />
      </div>
    </template>
  </UModal>
</template>
