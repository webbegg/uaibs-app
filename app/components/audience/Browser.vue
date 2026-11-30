<script setup lang="ts">
// What a browser fingerprint could read from this device. Read here, shown
// here, never sent (EDPB Guidelines 2/2023 §44: no "gaining of access" while
// the information stays on the device). Not used for targeting. The
// fingerprint itself is a placeholder: a later feature, only with consent.
interface Property { label: string, value: string, bits: number }

// Rough identifying entropy per property, in bits (order of magnitude from
// published fingerprinting studies). Illustrative only.
const properties = ref<Property[]>([])

onMounted(() => {
  const nav = navigator as Navigator & { deviceMemory?: number, connection?: { effectiveType?: string } }
  const mq = (q: string) => window.matchMedia(q).matches
  properties.value = [
    { label: 'Timezone', value: Intl.DateTimeFormat().resolvedOptions().timeZone, bits: 3 },
    { label: 'Languages', value: [...nav.languages].join(', '), bits: 5 },
    { label: 'Screen', value: `${screen.width} × ${screen.height}, ${screen.colorDepth}-bit`, bits: 5 },
    { label: 'Pixel ratio', value: String(window.devicePixelRatio), bits: 2 },
    { label: 'Touch points', value: String(nav.maxTouchPoints), bits: 1 },
    { label: 'CPU cores', value: String(nav.hardwareConcurrency ?? 'hidden'), bits: 2 },
    { label: 'Device memory', value: nav.deviceMemory ? `${nav.deviceMemory} GB` : 'hidden', bits: 2 },
    { label: 'Connection', value: nav.connection?.effectiveType ?? 'hidden', bits: 1 },
    { label: 'Colour scheme', value: mq('(prefers-color-scheme: dark)') ? 'dark' : 'light', bits: 1 },
    { label: 'Reduced motion', value: mq('(prefers-reduced-motion: reduce)') ? 'yes' : 'no', bits: 1 }
  ]
})

const bits = computed(() => properties.value.reduce((sum, p) => sum + p.bits, 0))
</script>

<template>
  <div class="space-y-5">
    <UAlert
      color="info"
      variant="subtle"
      icon="i-lucide-shield-check"
      title="Read on this device only"
      description="Nothing on this tab is sent to the server or used for targeting. Combined, these values can single out a device, which is why EU law treats fingerprinting like cookies (ePrivacy Art. 5(3); EDPB Guidelines 2/2023)."
    />

    <section aria-labelledby="browser-props">
      <div class="flex items-end justify-between">
        <h3
          id="browser-props"
          class="text-xs font-medium tracking-wide text-muted uppercase"
        >
          Device properties
        </h3>
        <p class="text-xs text-muted">
          ~{{ bits }} bits ≈ 1 in {{ (2 ** bits).toLocaleString('en-GB') }}
        </p>
      </div>
      <ClientOnly>
        <ul class="mt-2 divide-y divide-default">
          <li
            v-for="p in properties"
            :key="p.label"
            class="grid grid-cols-[7rem_1fr_3rem] gap-2 py-1.5 text-sm"
          >
            <span class="text-muted">{{ p.label }}</span>
            <span class="break-words text-highlighted">{{ p.value }}</span>
            <span class="text-right text-xs text-dimmed tabular-nums">~{{ p.bits }} b</span>
          </li>
        </ul>
      </ClientOnly>
    </section>

    <section
      aria-labelledby="browser-fp"
      class="rounded-md border border-dashed border-default p-3"
    >
      <div class="flex items-center justify-between gap-2">
        <h3
          id="browser-fp"
          class="text-sm font-medium text-highlighted"
        >
          Device fingerprint
        </h3>
        <UBadge
          color="neutral"
          variant="outline"
          size="sm"
          label="Simulated · planned"
        />
      </div>
      <p class="mt-2 font-mono text-sm text-dimmed">
        fp_sim_••••••••••••
      </p>
      <p class="mt-2 text-xs text-muted">
        Placeholder: not computed. A later feature, to link return visits only after the visitor consents, as a pseudonymous id (still personal data). Needs counsel before it is built.
      </p>
      <USwitch
        class="mt-2"
        disabled
        :model-value="false"
        label="Use fingerprint (needs consent)"
      />
    </section>
  </div>
</template>
