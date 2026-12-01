<script setup lang="ts">
import type { NodeAction } from '@a2ui/web_core'
import type { BookingView, PageData, QuoteView } from '@uai/storefront/page-data'
import type { A2uiComponentProps } from '#a2ui/catalog/types'
import { boardLabel, nightsBetween, useHotelMeta } from './meta'
import { runAction } from './run-action'

// The reservation summary (side panel): the stay with the hotel's check-in
// and check-out times, the chosen rate and its one all-in total (taxes
// included, no fees added later), and how to reach the hotel.
const p = defineProps<A2uiComponentProps<{
  quote?: QuoteView
  hotel?: PageData['hotel']
  booking?: BookingView
  action?: NodeAction
}>>()
const { t, money, shortDate } = useHotelMeta()

// With a quote, the stay it was priced for; the search bar may hold another.
const party = computed(() => p.props.quote?.stay ?? p.props.booking)
const stay = computed(() => {
  const b = party.value
  if (!b?.checkIn || !b.checkOut) return undefined
  return { ...b, nights: nightsBetween(b.checkIn, b.checkOut) }
})

const cancellation = computed(() => {
  const q = p.props.quote
  if (!q) return ''
  if (!q.freeCancellation) return t('nonRefundable')
  return q.freeCancellationHours ? t('freeCancel', { h: q.freeCancellationHours }) : t('freeCancellation')
})
</script>

<template>
  <section
    v-bind="a11y"
    class="surface overflow-hidden"
  >
    <div class="flex flex-col gap-4 p-5">
      <div>
        <p class="eyebrow">
          {{ t('yourStay') }}
        </p>
        <p
          v-if="p.props.hotel"
          class="font-semibold text-highlighted"
        >
          {{ p.props.hotel.name }}
        </p>
      </div>

      <div class="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <div>
          <p class="eyebrow">
            {{ t('checkIn') }}
          </p>
          <p class="font-semibold">
            {{ stay ? shortDate(stay.checkIn) : '—' }}
          </p>
          <p
            v-if="p.props.hotel"
            class="text-xs text-muted"
          >
            {{ t('fromTime', { time: p.props.hotel.checkInTime }) }}
          </p>
        </div>
        <span
          v-if="stay"
          class="rounded-full border border-default px-2 text-xs text-muted"
        >{{ t('nights', { n: stay.nights }) }}</span>
        <span v-else />
        <div class="text-end">
          <p class="eyebrow">
            {{ t('checkOut') }}
          </p>
          <p class="font-semibold">
            {{ stay ? shortDate(stay.checkOut) : '—' }}
          </p>
          <p
            v-if="p.props.hotel"
            class="text-xs text-muted"
          >
            {{ t('untilTime', { time: p.props.hotel.checkOutTime }) }}
          </p>
        </div>
      </div>

      <p
        v-if="party"
        class="flex items-center gap-1.5 text-sm text-muted"
      >
        <UIcon
          name="i-lucide-users"
          class="size-4"
        />
        {{ t('adultCount', { n: party.adults }) }}<template v-if="party.children.length">
          , {{ t('childCount', { n: party.children.length }) }}
        </template>
      </p>
    </div>

    <div class="border-t border-default bg-elevated/30 p-5">
      <template v-if="p.props.quote">
        <p class="font-semibold text-highlighted">
          {{ p.props.quote.roomName }}
        </p>
        <p class="text-sm text-muted">
          {{ boardLabel(t, p.props.quote.board) }} · {{ p.props.quote.ratePlanName }}
        </p>
        <p class="mt-1 flex items-center gap-1.5 text-sm">
          <span
            class="size-2 rounded-full"
            :class="p.props.quote.freeCancellation ? 'bg-success' : 'bg-warning'"
          />{{ cancellation }}
        </p>
        <div class="mt-4 flex items-end justify-between gap-2">
          <p class="text-xs text-muted">
            {{ t('totalIncl', { n: p.props.quote.nights }) }}
          </p>
          <p class="text-2xl font-bold text-highlighted">
            {{ money(p.props.quote.totalCents) }}
          </p>
        </div>
        <UButton
          v-if="p.props.action"
          block
          size="lg"
          class="mt-4"
          trailing-icon="i-lucide-arrow-right"
          :label="t('continue')"
          @click="runAction(p.props.action, node)"
        />
      </template>
      <div
        v-else
        class="flex flex-col items-center gap-3 py-2 text-center"
      >
        <UIcon
          name="i-lucide-bed-double"
          class="size-6 text-muted"
        />
        <p class="text-sm">
          {{ t('chooseRate') }}
        </p>
        <ol class="flex items-center gap-2 text-xs text-muted">
          <li class="flex items-center gap-1.5">
            <UIcon
              name="i-lucide-check"
              class="size-3.5"
              :class="stay && 'text-success'"
            />{{ t('stepDates') }}
          </li>
          <li
            aria-hidden="true"
            class="h-px w-6 bg-(--ui-border)"
          />
          <li class="flex items-center gap-1.5">
            <span class="grid size-4 place-items-center rounded-full border border-default text-[10px]">2</span>{{ t('stepRoom') }}
          </li>
        </ol>
      </div>
    </div>

    <div
      v-if="p.props.hotel"
      class="flex flex-col gap-1.5 border-t border-default p-5 text-sm text-muted"
    >
      <p class="flex items-start gap-2">
        <UIcon
          name="i-lucide-map-pin"
          class="mt-0.5 size-4 shrink-0"
        />{{ p.props.hotel.address }}
      </p>
      <a
        :href="`tel:${p.props.hotel.phone.replace(/\s+/g, '')}`"
        class="flex items-center gap-2 hover:text-default"
      >
        <UIcon
          name="i-lucide-phone"
          class="size-4 shrink-0"
        />{{ p.props.hotel.phone }}
      </a>
    </div>
  </section>
</template>
