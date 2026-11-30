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

const { t, shortDate, locale } = useHotelMeta()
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

// Shorter labels for the one-row stuck bar on phones (the aria-labels keep the full text).
const datesShort = computed(() => {
  const { checkIn, checkOut } = booking.value
  if (!checkIn || !checkOut || invalid.value) return datesLabel.value
  const at = (iso: string) => new Date(`${iso}T00:00:00Z`)
  // A range like "2–9 Aug", localised ("2.–9. Aug." in German).
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }).formatRange(at(checkIn), at(checkOut))
})
const guestsShort = computed(() => {
  const { adults, children } = booking.value
  return children.length ? `${adults} + ${children.length}` : String(adults)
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

// Sticky on scroll: the bar moves into the header row, right of the logo
// (the element marked data-header-start), and takes the width left there.
// Over the last STICK_RANGE px before its sticky line it compacts and slides
// right, driven by the scroll position (no timed animation). Its lost height
// goes into margin-bottom, so the content below never moves while it shrinks.
const STICK_RANGE = 120
const LOGO_GAP = 12
const bar = ref<HTMLFormElement>()
let fullHeight = 0
let frame = 0

function measure() {
  const el = bar.value
  if (!el) return
  el.style.setProperty('--stuck', '0')
  delete el.dataset.stuck
  el.style.marginBottom = ''
  fullHeight = el.offsetHeight
  const logo = document.querySelector('[data-header-start]')?.getBoundingClientRect()
  const shift = logo ? Math.max(0, logo.right + LOGO_GAP - el.getBoundingClientRect().left) : 0
  el.style.setProperty('--shift', `${shift}px`)
  follow()
}

function follow() {
  frame = 0
  const el = bar.value
  if (!el) return
  const line = parseFloat(getComputedStyle(el).top) || 0
  const stuck = Math.min(1, Math.max(0, 1 - (el.getBoundingClientRect().top - line) / STICK_RANGE))
  el.style.setProperty('--stuck', stuck.toFixed(3))
  if (stuck >= 1) el.dataset.stuck = ''
  else delete el.dataset.stuck
  el.style.marginBottom = `${fullHeight - el.offsetHeight}px`
}

const onScroll = () => {
  frame ||= requestAnimationFrame(follow)
}
onMounted(() => {
  measure()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', measure, { passive: true })
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', measure)
})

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
    ref="bar"
    v-bind="a11y"
    data-part="bar"
    class="surface-raised sticky top-[calc((var(--ui-header-height)-2.625rem)/2)] z-[60] grid grid-cols-1 items-stretch gap-1 sm:grid-cols-[1.4fr_1fr_auto]"
    @submit.prevent="search"
  >
    <UPopover :content="{ align: 'start' }">
      <button
        type="button"
        data-part="field"
        class="flex min-w-0 items-center gap-3 rounded-md px-3 text-start hover:bg-elevated/60 focus-visible:outline-2 outline-primary"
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
          ><span
            data-part="long"
            data-testid="dates"
          >{{ datesLabel }}</span><span
            data-part="short"
            aria-hidden="true"
          >{{ datesShort }}</span></span>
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
        data-part="field guests"
        class="flex min-w-0 items-center gap-3 rounded-md px-3 text-start hover:bg-elevated/60 focus-visible:outline-2 outline-primary sm:border-s sm:border-default sm:rounded-s-none"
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
          ><span
            data-part="long"
            data-testid="guests"
          >{{ guestsLabel }}</span><span
            data-part="short"
            aria-hidden="true"
          >{{ guestsShort }}</span></span>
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
      data-part="submit"
      class="justify-center px-6"
      :disabled="!p.props.action || invalid"
    />
  </form>
</template>

<style scoped>
/* --stuck runs 0 (inline) to 1 (stuck under the header), set from the scroll. */
/* Slides right of the logo as it rises; the width shrinks with it. */
[data-part="bar"] {
  padding: calc(0.375rem - 0.125rem * var(--stuck, 0));
  margin-inline-start: calc(var(--shift, 0px) * var(--stuck, 0));
}

[data-part~="field"] {
  padding-block: calc(0.5rem - 0.3rem * var(--stuck, 0));
}

[data-part~="field"] .eyebrow {
  overflow: hidden;
  max-height: calc(1.1rem * (1 - var(--stuck, 0)));
  opacity: calc(1 - 1.6 * var(--stuck, 0));
}

[data-part="submit"] {
  padding-block: calc(0.5rem - 0.25rem * var(--stuck, 0));
}

[data-part="short"] {
  display: none;
}

/* Phones: three stacked rows inline, one row (short labels, icon-only
   Search) once stuck. */
@media (width < 40rem) {
  [data-stuck] [data-part="short"] {
    display: inline;
  }

  [data-stuck] [data-part="long"] {
    display: none;
  }

  [data-stuck] {
    grid-template-columns: minmax(0, 1fr) auto auto;
  }

  [data-stuck] [data-part~="guests"] {
    border-inline-start: 1px solid var(--ui-border);
    border-start-start-radius: 0;
    border-end-start-radius: 0;
  }

  [data-stuck] [data-part~="field"] {
    gap: 0.5rem;
    padding-inline: 0.5rem;
  }

  /* Field icons go: the row beside the logo is narrow. */
  [data-stuck] [data-part~="field"] > :first-child {
    display: none;
  }

  [data-stuck] [data-part="submit"] {
    padding-inline: 0.625rem;
  }

  [data-stuck] [data-part="submit"] :deep([data-slot="label"]) {
    display: none;
  }
}
</style>
