<script setup lang="ts">
import { createHotelMeta, boardLabel } from '~/a2ui/catalog/hotel/meta'

// Booking handoff: the room and rate chosen on `/`. A stub until checkout
// exists. The quote came from the browser, so checkout must price it again
// on the server; this page only shows it. Client-only (route rules).
const handoff = useBookingHandoff()
if (!handoff.value) await navigateTo('/', { replace: true })

const meta = computed(() => createHotelMeta(handoff.value?.locale, handoff.value?.currency))
</script>

<template>
  <UContainer
    v-if="handoff"
    class="py-10 max-w-xl"
  >
    <div class="surface-raised rounded-xl p-6 flex flex-col gap-4">
      <h1 class="text-2xl font-semibold text-highlighted">
        {{ meta.t('checkoutTitle') }}
      </h1>
      <div class="flex flex-col gap-1">
        <p class="font-medium text-highlighted">
          {{ handoff.quote.roomName }}
        </p>
        <p class="text-sm text-muted">
          {{ handoff.quote.ratePlanName }} · {{ boardLabel(meta.t, handoff.quote.board) }}
        </p>
        <p class="text-sm text-muted">
          {{ meta.shortDate(handoff.quote.stay.checkIn) }} – {{ meta.shortDate(handoff.quote.stay.checkOut) }}
          · {{ meta.t('adultCount', { n: handoff.quote.stay.adults }) }}<template v-if="handoff.quote.stay.children.length">
            , {{ meta.t('childCount', { n: handoff.quote.stay.children.length }) }}
          </template>
        </p>
      </div>
      <div class="flex items-baseline justify-between border-t border-default pt-4">
        <span class="text-sm text-muted">{{ meta.t('totalIncl', { n: handoff.quote.nights }) }}</span>
        <span class="text-2xl font-semibold text-highlighted">{{ meta.money(handoff.quote.totalCents) }}</span>
      </div>
      <UAlert
        color="neutral"
        variant="subtle"
        icon="i-lucide-info"
        :title="meta.t('checkoutDemo')"
      />
      <UButton
        to="/"
        color="neutral"
        variant="outline"
        icon="i-lucide-arrow-left"
        :label="meta.t('backToRooms')"
        class="self-start"
      />
    </div>
  </UContainer>
</template>
