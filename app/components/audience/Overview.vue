<script setup lang="ts">
import type { AudienceData } from './Panel.vue'

const props = defineProps<{ data: AudienceData }>()

const pct = (n: number) => Math.round(n * 100)
const hotelName = (id: string | null) => props.data.hotels.find(h => h.id === id)?.name ?? id
const tierLabel = { context: 'Request context', session: 'This visit', network: 'Network (consent)' } as const
const level = (n: number) => n >= 0.7 ? 'success' : n >= 0.4 ? 'warning' : 'neutral'
const dimensions = computed(() => props.data.audience.dimensions.map(d => ({
  ...d,
  value: d.id === 'hotel' ? hotelName(d.value) : d.value
})))
</script>

<template>
  <div class="space-y-5">
    <section aria-labelledby="audience-targeting">
      <div class="flex items-end justify-between">
        <h3
          id="audience-targeting"
          class="text-xs font-medium tracking-wide text-muted uppercase"
        >
          Targeting
        </h3>
        <p class="text-3xl font-semibold text-highlighted tabular-nums">
          {{ pct(data.audience.targeting) }}%
        </p>
      </div>
      <UProgress
        :model-value="pct(data.audience.targeting)"
        :color="level(data.audience.targeting)"
        class="mt-2"
      />
      <p class="mt-2 text-xs text-muted">
        How sure we are about who this visitor is: a weighted mean of trip type, party, hotel, dates, market, language and device. For the team only, never shown to guests.
      </p>
    </section>

    <section
      aria-labelledby="audience-decision"
      class="rounded-md border border-default p-3"
    >
      <h3
        id="audience-decision"
        class="text-xs font-medium tracking-wide text-muted uppercase"
      >
        Page decision (inferIntent)
      </h3>
      <p class="mt-1 text-sm text-highlighted">
        <span class="font-semibold capitalize">{{ data.intent.segment }}</span> page for {{ hotelName(data.intent.hotelId) }}
      </p>
      <div class="mt-2 flex flex-wrap gap-1">
        <UBadge
          v-for="t in data.intent.tiers"
          :key="t"
          size="sm"
          variant="subtle"
          :label="tierLabel[t]"
        />
        <UBadge
          v-if="!data.intent.tiers.length"
          size="sm"
          color="neutral"
          variant="subtle"
          label="No signals: neutral page"
        />
      </div>
      <ul
        v-if="data.intent.reasons.length"
        class="mt-2 list-disc space-y-0.5 pl-4 text-xs text-muted"
      >
        <li
          v-for="r in data.intent.reasons"
          :key="r"
        >
          {{ r }}
        </li>
      </ul>
    </section>

    <section aria-labelledby="audience-trip">
      <h3
        id="audience-trip"
        class="text-xs font-medium tracking-wide text-muted uppercase"
      >
        Trip type
      </h3>
      <ul class="mt-2 space-y-1.5">
        <li
          v-for="t in data.audience.tripTypes"
          :key="t.type"
          class="grid grid-cols-[5rem_1fr_2.5rem] items-center gap-2 text-sm"
        >
          <span class="capitalize">{{ t.type }}</span>
          <UProgress
            :model-value="pct(t.score)"
            size="sm"
            :color="t.type === data.audience.dimensions.find(d => d.id === 'tripType')?.value ? 'primary' : 'neutral'"
          />
          <span class="text-right text-xs text-muted tabular-nums">{{ pct(t.score) }}%</span>
        </li>
      </ul>
    </section>

    <section aria-labelledby="audience-dimensions">
      <h3
        id="audience-dimensions"
        class="text-xs font-medium tracking-wide text-muted uppercase"
      >
        Audience dimensions
      </h3>
      <table class="mt-2 w-full text-sm">
        <tbody class="divide-y divide-default">
          <tr
            v-for="d in dimensions"
            :key="d.id"
          >
            <th
              scope="row"
              class="py-1.5 pr-2 text-left font-normal text-muted"
            >
              {{ d.label }}
            </th>
            <td class="py-1.5 pr-2 text-highlighted">
              <UTooltip
                :text="d.evidence.length ? `From: ${d.evidence.join(', ')}` : 'No signal'"
              >
                <span :class="d.value ? '' : 'text-dimmed'">{{ d.value ?? 'unknown' }}</span>
              </UTooltip>
            </td>
            <td class="w-16 py-1.5 text-right">
              <UBadge
                size="sm"
                variant="soft"
                :color="level(d.confidence)"
                :label="`${pct(d.confidence)}%`"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>
