<script setup lang="ts">
import type { NodeAction } from '@a2ui/web_core'
import type { BookingView } from '#shared/hotel/page-data'
import type { A2uiComponentProps } from '../types'
import { useHotelMeta } from './meta'

const p = defineProps<A2uiComponentProps<{
  booking?: BookingView
  setBooking?: (value: BookingView) => void
  action?: NodeAction
}>>()

const { t } = useHotelMeta()
const AGES = Array.from({ length: 18 }, (_, age) => ({ label: String(age), value: age }))

const booking = computed<BookingView>(() => p.props.booking ?? { checkIn: '', checkOut: '', adults: 2, children: [] })

function patch(change: Partial<BookingView>) {
  p.props.setBooking?.({ ...booking.value, ...change })
}

function setCheckIn(checkIn: string) {
  // A check-out on or before the new check-in is no longer valid.
  const stale = booking.value.checkOut && checkIn && booking.value.checkOut <= checkIn
  patch(stale ? { checkIn, checkOut: '' } : { checkIn })
}

// ISO dates compare as strings. Empty dates are allowed (search without dates).
const datesInvalid = computed(() => Boolean(booking.value.checkIn && booking.value.checkOut && booking.value.checkOut <= booking.value.checkIn))

function setChildCount(count: number | null | undefined) {
  const n = Math.max(0, Math.min(6, Number(count ?? 0)))
  const ages = booking.value.children.slice(0, n)
  while (ages.length < n) ages.push(8)
  patch({ children: ages })
}

function setChildAge(index: number, age: number) {
  const ages = [...booking.value.children]
  ages[index] = age
  patch({ children: ages })
}

function search() {
  if (datesInvalid.value) return
  try {
    void Promise.resolve(p.props.action?.()).catch((err: unknown) => console.error('[a2ui] BookingWidget search failed', err))
  } catch (err) {
    console.error('[a2ui] BookingWidget search failed', err)
  }
}
</script>

<template>
  <UCard v-bind="a11y">
    <form
      class="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto_auto_auto] items-end"
      @submit.prevent="search"
    >
      <UFormField :label="t('checkIn')">
        <UInput
          type="date"
          class="w-full"
          :model-value="booking.checkIn"
          @update:model-value="v => setCheckIn(String(v ?? ''))"
        />
      </UFormField>
      <UFormField :label="t('checkOut')">
        <UInput
          type="date"
          class="w-full"
          :min="booking.checkIn || undefined"
          :model-value="booking.checkOut"
          @update:model-value="v => patch({ checkOut: String(v ?? '') })"
        />
      </UFormField>
      <UFormField :label="t('adults')">
        <UInputNumber
          :min="1"
          :max="8"
          class="w-28"
          :model-value="booking.adults"
          @update:model-value="v => patch({ adults: Number(v ?? 1) })"
        />
      </UFormField>
      <UFormField :label="t('children')">
        <UInputNumber
          :min="0"
          :max="6"
          class="w-28"
          :model-value="booking.children.length"
          @update:model-value="setChildCount"
        />
      </UFormField>
      <UButton
        type="submit"
        icon="i-lucide-search"
        :label="t('search')"
        :disabled="!p.props.action || datesInvalid"
      />
      <div
        v-if="booking.children.length"
        class="flex flex-wrap gap-3 sm:col-span-2 lg:col-span-5"
      >
        <UFormField
          v-for="(age, i) in booking.children"
          :key="i"
          :label="t('childAge', { n: i + 1 })"
        >
          <USelect
            :items="AGES"
            class="w-24"
            :model-value="age"
            @update:model-value="v => setChildAge(i, Number(v))"
          />
        </UFormField>
      </div>
    </form>
  </UCard>
</template>
