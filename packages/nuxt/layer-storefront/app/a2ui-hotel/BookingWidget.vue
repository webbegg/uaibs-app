<script setup lang="ts">
import type { NodeAction } from '@a2ui/web_core'
import { getLocalTimeZone, parseDate, today, type DateValue } from '@internationalized/date'
import type { BookingView } from '@uai/storefront/page-data'
import type { A2uiComponentProps } from '#a2ui/catalog/types'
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

// Docking: once the bar scrolls under the header it docks into the header
// row as a compact pill (one row, short labels, icon-only Search), sized to
// its content and right-aligned, never wider than the space right of the
// logo (the element marked data-header-start). The change is a FLIP morph:
// the pill animates from where the bar was to where it lands, and back when
// it undocks. A placeholder keeps the bar's inline height, so the page below
// never moves.
const LOGO_GAP = 12
const MORPH = { duration: 320, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }
const slot = ref<HTMLDivElement>()
const bar = ref<HTMLFormElement>()
const docked = ref(false)
const inlineHeight = ref(0)
let morph: Animation | undefined
let frame = 0

const headerHeight = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui-header-height')) * 16 || 64

// Where the docked pill may sit, from the inline bar (call while undocked).
function measure() {
  const el = bar.value
  if (!el || docked.value) return
  const rect = el.getBoundingClientRect()
  const logo = document.querySelector('[data-header-start]')?.getBoundingClientRect()
  const start = logo ? logo.right + LOGO_GAP : rect.left
  // On wide screens the pill lines up with the side panel (data-dock-match)
  // when it sits beside the main column, not stacked under it.
  const side = document.querySelector('[data-dock-match]')?.getBoundingClientRect()
  const match = side?.width && side.left > rect.left + 1 ? side : undefined
  const right = match?.right ?? rect.right
  inlineHeight.value = el.offsetHeight
  el.style.setProperty('--dock-right', `${document.documentElement.clientWidth - right}px`)
  el.style.setProperty('--dock-max', `${Math.max(0, right - start)}px`)
  if (match) el.style.setProperty('--dock-width', `${match.width}px`)
  else el.style.removeProperty('--dock-width')
}

async function setDocked(next: boolean) {
  const el = bar.value
  if (!el || next === docked.value) return
  if (!next) el.blur()
  const from = el.getBoundingClientRect()
  morph?.cancel()
  if (next) measure()
  docked.value = next
  await nextTick()
  const to = el.getBoundingClientRect()
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  morph = el.animate([
    { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)`, width: `${from.width}px`, height: `${from.height}px`, overflow: 'hidden' },
    { transform: 'none', width: `${to.width}px`, height: `${to.height}px`, overflow: 'hidden' }
  ], MORPH)
  // A cancelled morph (the next dock/undock) rejects `finished`; that is expected.
  morph.finished.catch(() => {})
}

function follow() {
  frame = 0
  const rect = slot.value?.getBoundingClientRect()
  // No layout (hidden, or a DOM without layout): stay inline.
  if (rect?.height) void setDocked(rect.top < headerHeight())
}

const onScroll = () => {
  frame ||= requestAnimationFrame(follow)
}
const onResize = () => {
  measure()
  follow()
}
onMounted(() => {
  measure()
  follow()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onResize, { passive: true })
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  morph?.cancel()
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onResize)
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
  <div
    ref="slot"
    :style="docked ? { height: `${inlineHeight}px` } : undefined"
  >
    <form
      ref="bar"
      v-bind="a11y"
      data-part="bar"
      :data-docked="docked || undefined"
      class="surface-raised grid grid-cols-1 items-stretch gap-1 p-1.5 sm:grid-cols-[1.4fr_1fr_auto]"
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
        :size="docked ? 'md' : 'xl'"
        icon="i-lucide-search"
        :label="docked ? undefined : t('search')"
        :aria-label="t('search')"
        :square="docked"
        data-part="submit"
        class="justify-center"
        :class="!docked && 'px-6'"
        :disabled="!p.props.action || invalid"
      />
    </form>
  </div>
</template>

<style scoped>
[data-part~="field"] {
  padding-block: 0.5rem;
}

[data-part="short"] {
  display: none;
}

/* Docked: a compact pill in the header row, right-aligned, as wide as its
   content and never wider than the space right of the logo. */
[data-docked] {
  position: fixed;
  z-index: 60;
  top: calc((var(--ui-header-height) - 2.75rem) / 2);
  right: var(--dock-right, 1rem);
  display: flex;
  width: var(--dock-width, auto);
  max-width: var(--dock-max, calc(100vw - 2rem));
  height: 2.75rem;
  padding: 0.25rem;
  gap: 0.125rem;
  border-radius: 999px;
}

/* Given a set width (the side panel's), the dates take the slack. */
[data-docked] [data-part~="field"]:not([data-part~="guests"]) {
  flex: 1 1 auto;
}

[data-docked] [data-part~="field"] {
  gap: 0.5rem;
  padding: 0 0.75rem;
  border-radius: 999px;
  font-size: 0.875rem;
}

[data-docked] [data-part~="field"] > :first-child {
  width: 1rem;
  height: 1rem;
}

[data-docked] [data-part~="guests"] {
  border-inline-start: 1px solid var(--ui-border);
  border-radius: 0 999px 999px 0;
}

[data-docked] .eyebrow,
[data-docked] [data-part="long"] {
  display: none;
}

[data-docked] [data-part="short"] {
  display: inline;
}

[data-docked] [data-part="submit"] {
  border-radius: 999px;
  flex: none;
}

/* The new content fades in while the pill morphs. */
[data-docked] > * {
  animation: dock-in 260ms ease-out;
}

@keyframes dock-in {
  from {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  [data-docked] > * {
    animation: none;
  }
}

/* Phones: no room for the field icons beside the logo. */
@media (width < 40rem) {
  [data-docked] [data-part~="field"] {
    padding: 0 0.5rem;
  }

  [data-docked] [data-part~="field"] > :first-child {
    display: none;
  }
}
</style>
