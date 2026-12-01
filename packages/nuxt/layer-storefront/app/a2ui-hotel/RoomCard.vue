<script setup lang="ts">
import { sanitizeMediaUrl, type NodeAction } from '@a2ui/web_core'
import type { ChoiceView, RateView, RoomView } from '@uai/storefront/page-data'
import type { A2uiComponentProps } from '#a2ui/catalog/types'
import { amenity } from './amenities'
import { boardLabel, useHotelMeta } from './meta'
import { runAction } from './run-action'

// A room with its photos, facts and, for a searched stay, every rate grouped
// by board (cheapest board first). Each rate's Book button writes `/choice`
// and fires the card's `selectRoom` event, which quotes that exact rate.
const p = defineProps<A2uiComponentProps<{
  room?: RoomView
  pitch?: string
  choice?: ChoiceView
  setChoice?: (value: ChoiceView) => void
  action?: NodeAction
}>>()

const { t, money, locale } = useHotelMeta()
const VISIBLE_AMENITIES = 4

const photos = computed(() => (p.props.room?.photos ?? []).flatMap((photo) => {
  const src = sanitizeMediaUrl(photo.url)
  return src ? [{ src, alt: photo.alt }] : []
}))
const photoIndex = ref(0)

const showAllAmenities = ref(false)
const amenities = computed(() => (p.props.room?.amenities ?? []).map(key => ({ key, ...amenity(key, locale) })))
const shownAmenities = computed(() => showAllAmenities.value ? amenities.value : amenities.value.slice(0, VISIBLE_AMENITIES))

interface BoardGroup { board: string, from: number, rates: RateView[] }
const groups = computed<BoardGroup[]>(() => {
  const byBoard = new Map<string, RateView[]>()
  for (const rate of p.props.room?.rates ?? []) byBoard.set(rate.board, [...(byBoard.get(rate.board) ?? []), rate])
  return [...byBoard].map(([board, rates]) => {
    const sorted = [...rates].sort((a, b) => a.totalCents - b.totalCents)
    return { board, from: sorted[0]!.totalCents, rates: sorted }
  }).sort((a, b) => a.from - b.from)
})

// Without a writable `/choice` a Book button could not say which rate it is.
const canBook = computed(() => Boolean(p.props.action && p.props.choice !== undefined))

function book(board: string, rate: RateView) {
  p.props.setChoice?.({ ratePlanId: rate.ratePlanId, board })
  runAction(p.props.action, p.node)
}

function terms(rate: RateView): string {
  if (!rate.freeCancellation) return t('nonRefundableTerms')
  return rate.freeCancellationHours ? t('freeCancel', { h: rate.freeCancellationHours }) : t('freeCancellation')
}
</script>

<template>
  <article
    v-if="p.props.room"
    v-bind="a11y"
    class="surface overflow-hidden"
  >
    <div class="grid md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div
        v-if="photos.length"
        class="relative bg-muted"
      >
        <UCarousel
          v-slot="{ item }"
          :items="photos"
          :arrows="photos.length > 1"
          :prev="{ color: 'neutral', variant: 'solid', size: 'xs' }"
          :next="{ color: 'neutral', variant: 'solid', size: 'xs' }"
          :ui="{ root: 'h-full', viewport: 'h-full', container: 'h-full ms-0', item: 'ps-0', prev: 'start-3 sm:start-3', next: 'end-3 sm:end-3' }"
          class="h-full"
          @select="(i: number) => photoIndex = i"
        >
          <img
            :src="item.src"
            :alt="item.alt"
            class="aspect-[4/3] size-full object-cover md:aspect-auto md:min-h-64"
            loading="lazy"
          >
        </UCarousel>
        <span
          v-if="photos.length > 1"
          class="absolute bottom-3 end-3 rounded-md bg-black/60 px-2 py-0.5 text-xs font-medium text-white"
          :aria-label="t('photo', { n: photoIndex + 1, total: photos.length })"
        >{{ photoIndex + 1 }} / {{ photos.length }}</span>
      </div>

      <div class="flex flex-col gap-3 p-5">
        <div class="flex items-start justify-between gap-4">
          <h3 class="text-lg font-bold text-highlighted">
            {{ p.props.room.name }}
          </h3>
          <div
            v-if="p.props.room.fromTotal"
            class="shrink-0 text-end"
          >
            <p class="eyebrow">
              {{ t('from') }}
            </p>
            <p class="text-2xl font-semibold leading-tight text-highlighted">
              {{ money(p.props.room.fromTotal.amountCents) }}
            </p>
            <p class="text-xs text-muted">
              {{ t('forStay', { n: p.props.room.fromTotal.nights }) }}
            </p>
          </div>
        </div>

        <ul class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
          <li class="flex items-center gap-1.5">
            <UIcon
              name="i-lucide-maximize-2"
              class="size-4"
            />{{ t('size', { n: p.props.room.sizeM2 }) }}
          </li>
          <li class="flex items-center gap-1.5">
            <UIcon
              name="i-lucide-users"
              class="size-4"
            />{{ t('maxGuests', { n: p.props.room.maxOccupancy }) }}
          </li>
          <li v-if="p.props.room.adultsOnly">
            {{ t('adultsOnly') }}
          </li>
          <li
            v-if="p.props.room.unitsLeft"
            class="flex items-center gap-1.5 text-default"
          >
            <span class="size-2 rounded-full bg-success" />{{ t('unitsLeft', { n: p.props.room.unitsLeft }) }}
          </li>
        </ul>

        <p
          v-if="p.props.pitch"
          class="text-default"
        >
          {{ p.props.pitch }}
        </p>

        <ul class="flex flex-wrap gap-1.5">
          <li
            v-for="a in shownAmenities"
            :key="a.key"
          >
            <UBadge
              color="neutral"
              variant="outline"
              :icon="a.icon"
              :label="a.label"
              class="rounded-full font-normal"
            />
          </li>
          <li v-if="amenities.length > VISIBLE_AMENITIES && !showAllAmenities">
            <UButton
              color="neutral"
              variant="outline"
              size="xs"
              class="rounded-full"
              :label="t('more', { n: amenities.length - VISIBLE_AMENITIES })"
              @click="showAllAmenities = true"
            />
          </li>
        </ul>
      </div>
    </div>

    <div
      v-if="groups.length"
      class="divide-y divide-default border-t border-default"
    >
      <details
        v-for="(group, gi) in groups"
        :key="group.board"
        data-testid="board"
        :data-board="group.board"
        :open="gi === 0"
        class="group/board"
      >
        <summary class="flex cursor-pointer list-none items-center gap-3 px-5 py-3.5 hover:bg-elevated/50 [&::-webkit-details-marker]:hidden">
          <UIcon
            :name="group.board === 'RO' ? 'i-lucide-bed-double' : 'i-lucide-utensils'"
            class="size-4 text-muted"
          />
          <span class="font-semibold">{{ boardLabel(t, group.board) }}</span>
          <UBadge
            v-if="gi === 0"
            color="primary"
            variant="subtle"
            size="sm"
            class="rounded-full"
            :label="t('lowestRate')"
          />
          <span class="ms-auto text-sm"><span class="eyebrow me-1.5">{{ t('from') }}</span><span class="font-semibold">{{ money(group.from) }}</span></span>
          <UIcon
            name="i-lucide-chevron-down"
            class="size-4 text-muted transition-transform group-open/board:rotate-180"
          />
        </summary>
        <ul class="divide-y divide-default bg-elevated/30">
          <li
            v-for="rate in group.rates"
            :key="rate.ratePlanId"
            data-testid="rate"
            :data-plan="rate.ratePlanId"
            class="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4 sm:ps-12"
          >
            <div class="min-w-0 flex-1">
              <p class="flex items-center gap-2 font-medium">
                <span
                  class="size-2 rounded-full"
                  :class="rate.freeCancellation ? 'bg-success' : 'bg-warning'"
                />
                {{ rate.freeCancellation ? t('flexible') : t('nonRefundable') }}
              </p>
              <p class="mt-0.5 text-sm text-muted">
                {{ terms(rate) }}
              </p>
            </div>
            <div class="text-end">
              <p class="text-xl font-semibold text-highlighted">
                {{ money(rate.totalCents) }}
              </p>
              <p class="text-xs text-muted">
                {{ t('forStay', { n: rate.nights }) }}
              </p>
            </div>
            <UButton
              v-if="canBook"
              color="neutral"
              :label="t('book')"
              :aria-label="`${t('book')}: ${p.props.room.name}, ${boardLabel(t, group.board)}, ${rate.freeCancellation ? t('flexible') : t('nonRefundable')}`"
              @click="book(group.board, rate)"
            />
          </li>
        </ul>
      </details>
    </div>
    <p
      v-else-if="!p.props.room.fromTotal"
      class="border-t border-default px-5 py-3.5 text-sm text-muted"
    >
      {{ t('noDatesRates') }}
    </p>
  </article>
</template>
