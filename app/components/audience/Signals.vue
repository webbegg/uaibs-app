<script setup lang="ts">
import type { AudienceData } from './Panel.vue'

const props = defineProps<{ data: AudienceData }>()

const GROUPS = [
  { source: 'request', title: 'Request context', basis: 'Sent with every request; used for this request only, never stored or joined into an id.' },
  { source: 'session', title: 'This visit', basis: 'First-party behaviour on this site, kept for the session.' },
  { source: 'network', title: 'Network profile', basis: 'Past stays at network hotels: only with consent or a loyalty login.' }
] as const

const groups = computed(() => GROUPS.map(g => ({ ...g, signals: props.data.audience.signals.filter(s => s.source === g.source) })))
const pct = (n: number) => `${Math.round(n * 100)}%`
</script>

<template>
  <div class="space-y-5">
    <section
      v-for="g in groups"
      :key="g.source"
      :aria-label="g.title"
    >
      <h3 class="text-xs font-medium tracking-wide text-muted uppercase">
        {{ g.title }}
      </h3>
      <p class="mt-0.5 text-xs text-dimmed">
        {{ g.basis }}
      </p>
      <p
        v-if="!g.signals.length"
        class="mt-2 text-sm text-dimmed"
      >
        None in this profile.
      </p>
      <ul
        v-else
        class="mt-2 divide-y divide-default"
      >
        <li
          v-for="s in g.signals"
          :key="s.id"
          class="flex items-start justify-between gap-3 py-1.5 text-sm"
        >
          <div class="min-w-0">
            <p class="text-muted">
              {{ s.label }}
            </p>
            <p
              class="break-words text-highlighted"
              :class="{ 'line-through decoration-1': !s.used }"
            >
              {{ s.value }}
            </p>
          </div>
          <UBadge
            v-if="s.used"
            size="sm"
            variant="soft"
            :label="s.feeds.length ? `weight ${pct(s.weight)}` : 'info'"
          />
          <UBadge
            v-else
            size="sm"
            color="error"
            variant="soft"
            label="not used: no consent"
          />
        </li>
      </ul>
    </section>

    <section aria-labelledby="audience-live">
      <h3
        id="audience-live"
        class="text-xs font-medium tracking-wide text-muted uppercase"
      >
        This request, live
      </h3>
      <p class="mt-0.5 text-xs text-dimmed">
        What the server can read from your real request right now. It is not used: the page uses the profile above. Country, city and timezone need an edge that adds geo-IP headers.
      </p>
      <ul class="mt-2 divide-y divide-default">
        <li
          v-for="r in data.request.readings"
          :key="r.id"
          class="grid grid-cols-[7rem_1fr] gap-2 py-1.5 text-sm"
        >
          <span class="text-muted">{{ r.label }}</span>
          <span>
            <span :class="r.value ? 'text-highlighted' : 'text-dimmed'">{{ r.value ?? 'not available' }}</span>
            <span class="block text-xs text-dimmed">{{ r.from }}</span>
          </span>
        </li>
      </ul>
    </section>
  </div>
</template>
