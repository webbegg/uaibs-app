<script setup lang="ts">
import type { NodeAction } from '@a2ui/web_core'
import { getLocalTimeZone, parseDate, today, type DateValue } from '@internationalized/date'
import type { BookingView } from '#shared/hotel/page-data'
import type { A2uiComponentProps } from '../types'
import { nightsBetween, useHotelMeta } from './meta'
import { datesInvalid, emptyBooking, MAX_ADULTS, MAX_CHILDREN, withAdults, withChildAge, withChildCount, withRange } from './booking-form'

// The search bar: dates (range calendar), guests and Search, in one raised
// bar. Edits stay in a local draft; Search writes the draft to `/booking`
// (two-way binding) and fires the search. So `/booking` always describes
// the searched stay that the rooms, rates and quote were priced for.
const p = defineProps<A2uiComponentProps<{
  booking?: BookingView
  setBooking?: (value: BookingView) => void
  action?: NodeAction
}>>()

const { t, shortDate } = useHotelMeta()
const AGES = Array.from({ length: 18 }, (_, age) => ({ label: String(age), value: age }))
const minDate = today(getLocalTimeZone())

const copyOf = (b: BookingView | undefined): BookingView => (b ? { ...b, children: [...b.children] } : emptyBooking())
const draft = ref<BookingView>(copyOf(p.props.booking))
// A new search result (or any server update of /booking) resets the draft.
watch(() => p.props.booking, b => draft.value = copyOf(b), { deep: true })
const booking = computed<BookingView>(() => draft.value)
const invalid = computed(() => datesInvalid(booking.value))
const nights = computed(() => nightsBetween(booking.value.checkIn, booking.value.checkOut))

const datesLabel = computed(() => {
  const { checkIn, checkOut } = booking.value
  if (!checkIn) return t('anyDates')
  if (!checkOut || invalid.value) return shortDate(checkIn)
  return `${shortDate(checkIn)} – ${shortDate(checkOut)} · ${t('nights', { n: nights.value })}`
})

const guestsLabel = computed(() => {
  const { adults, children } = booking.value
  const parts = [t('adultCount', { n: adults })]
  if (children.length) parts.push(t('childCount', { n: children.length }))
  return parts.join(', ')
})

function toDate(iso: string): DateValue | undefined {
  try {
    return iso ? parseDate(iso) : undefined
  } catch {
    return undefined
  }
}

const range = computed({
  get: () => ({ start: toDate(booking.value.checkIn), end: invalid.value ? undefined : toDate(booking.value.checkOut) }),
  set: (value: { start?: DateValue, end?: DateValue } | null) =>
    write(withRange(booking.value, value?.start?.toString(), value?.end?.toString()))
})

function write(next: BookingView) {
  draft.value = next
}

function search() {
  if (invalid.value) return
  p.props.setBooking?.(copyOf(draft.value))
  try {
    void Promise.resolve(p.props.action?.()).catch((err: unknown) => console.error('[a2ui] BookingWidget search failed', err))
  } catch (err) {
    console.error('[a2ui] BookingWidget search failed', err)
  }
}
</script>

<template>
  <form
    v-bind="a11y"
    class="surface-raised grid grid-cols-1 items-stretch gap-1 p-1.5 sm:grid-cols-[1.4fr_1fr_auto]"
    @submit.prevent="search"
  >
    <UPopover :content="{ align: 'start' }">
      <button
        type="button"
        class="flex items-center gap-3 rounded-md px-3 py-2 text-start hover:bg-elevated/60 focus-visible:outline-2 outline-primary"
        :aria-label="`${t('selectDates')}: ${datesLabel}`"
      >
        <UIcon
          name="i-lucide-calendar-days"
          class="size-5 shrink-0 text-muted"
        />
        <span class="min-w-0">
          <span class="eyebrow block">{{ t('selectDates') }}</span>
          <span
            class="block truncate font-medium"
            :class="invalid && 'text-error'"
            data-testid="dates"
          >{{ datesLabel }}</span>
        </span>
      </button>
      <template #content>
        <UCalendar
          v-model="range"
          range
          :number-of-months="2"
          :min-value="minDate"
          class="p-2"
        />
      </template>
    </UPopover>

    <UPopover :content="{ align: 'start' }">
      <button
        type="button"
        class="flex items-center gap-3 rounded-md px-3 py-2 text-start hover:bg-elevated/60 focus-visible:outline-2 outline-primary sm:border-s sm:border-default sm:rounded-s-none"
        :aria-label="`${t('guests')}: ${guestsLabel}`"
      >
        <UIcon
          name="i-lucide-users"
          class="size-5 shrink-0 text-muted"
        />
        <span class="min-w-0">
          <span class="eyebrow block">{{ t('guests') }}</span>
          <span
            class="block truncate font-medium"
            data-testid="guests"
          >{{ guestsLabel }}</span>
        </span>
      </button>
      <template #content>
        <div class="grid w-72 gap-4 p-4">
          <UFormField
            :label="t('adults')"
            class="flex items-center justify-between"
          >
            <UInputNumber
              :min="1"
              :max="MAX_ADULTS"
              class="w-28"
              :model-value="booking.adults"
              @update:model-value="v => write(withAdults(booking, v))"
            />
          </UFormField>
          <UFormField
            :label="t('children')"
            class="flex items-center justify-between"
          >
            <UInputNumber
              :min="0"
              :max="MAX_CHILDREN"
              class="w-28"
              :model-value="booking.children.length"
              @update:model-value="v => write(withChildCount(booking, v))"
            />
          </UFormField>
          <div
            v-if="booking.children.length"
            class="grid grid-cols-3 gap-2"
          >
            <UFormField
              v-for="(age, i) in booking.children"
              :key="i"
              :label="t('childAge', { n: i + 1 })"
              :ui="{ label: 'text-xs' }"
            >
              <USelect
                :items="AGES"
                class="w-full"
                :model-value="age"
                @update:model-value="v => write(withChildAge(booking, i, v))"
              />
            </UFormField>
          </div>
        </div>
      </template>
    </UPopover>

    <UButton
      type="submit"
      size="xl"
      icon="i-lucide-search"
      :label="t('search')"
      class="justify-center px-6"
      :disabled="!p.props.action || invalid"
    />
  </form>
</template>
