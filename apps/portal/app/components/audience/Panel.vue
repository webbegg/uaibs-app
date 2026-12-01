<script setup lang="ts">
// Demo-only floating panel: who the page targets, from which signals, and how
// sure we are; plus pick a predefined persona or build a custom profile.
// Everything here is mock data about a fictitious visitor. Dark, so it never
// reads as part of the guest page: the `dark` class switches Nuxt UI's colour
// variables for the panel only, and its popovers (selects, menus, tooltips)
// are portalled into a dark layer next to it, not into the light body.
import type { ServerRoutes } from 'nuxt/schema'
// Through Nuxt UI's own alias, so it is the same module (and Symbol) the
// components inject; the package export path can resolve to another copy.
import { portalTargetInjectionKey } from '#ui/composables/usePortal'
import type { PersonalizationInput } from '#shared/profile/schema'

export type AudienceData = ServerRoutes['/api/dev/audience']['get']

const open = useState('audience-panel-open', () => false)
const portal = ref<HTMLElement>()
provide(portalTargetInjectionKey, computed(() => portal.value ?? 'body'))
const route = useRoute()
const toast = useToast()
// The page's query (utm_*, click ids, ?persona=) goes along, so the panel
// shows what this request carries.
const query = computed(() => Object.fromEntries(Object.entries(route.query).filter(([, v]) => typeof v === 'string')))
const { data, error, refresh } = await useFetch<AudienceData>('/api/dev/audience', { query, key: 'audience-panel' })

const pct = (n: number) => `${Math.round(n * 100)}%`
const targeting = computed(() => data.value ? pct(data.value.audience.targeting) : '–')

const tabs = [
  { label: 'Audience', icon: 'i-lucide-target', slot: 'audience' as const },
  { label: 'Signals', icon: 'i-lucide-radio-tower', slot: 'signals' as const },
  { label: 'Profile', icon: 'i-lucide-user-round-cog', slot: 'profile' as const },
  { label: 'Browser', icon: 'i-lucide-fingerprint', slot: 'browser' as const }
]

const saving = ref(false)
async function apply(body: { persona: string } | { profile: PersonalizationInput }) {
  saving.value = true
  try {
    await $fetch('/api/dev/audience', { method: 'POST', body })
    // Reload without `?persona=`, so the saved choice decides; the page is
    // composed server-side for it.
    const url = new URL(window.location.href)
    url.searchParams.delete('persona')
    window.location.assign(url.toString())
  } catch (err) {
    const issues = (err as { data?: { data?: { issues?: Array<{ path: string, message: string }> } } }).data?.data?.issues
    toast.add({
      color: 'error',
      icon: 'i-lucide-circle-alert',
      title: 'Profile not saved',
      description: issues?.map(i => `${i.path}: ${i.message}`).join(' · ') ?? String(err)
    })
    saving.value = false
  }
}
</script>

<template>
  <div class="fixed right-4 bottom-4 z-50 flex flex-col items-end gap-2 print:hidden">
    <!-- `dark` is Nuxt UI's colour-mode class (a variant, so the linter does not know it). -->
    <!-- eslint-disable better-tailwindcss/no-unknown-classes -->
    <UCard
      v-if="open"
      class="dark flex max-h-[min(44rem,calc(100dvh-6rem))] w-[min(30rem,calc(100vw-2rem))] flex-col text-default shadow-xl ring-default"
      :ui="{ header: 'px-4 py-3 sm:px-4', body: 'min-h-0 flex-1 overflow-y-auto p-0 sm:p-0' }"
      role="dialog"
      aria-label="Audience debug panel"
    >
      <template #header>
        <div class="flex items-center justify-between gap-2">
          <div class="min-w-0">
            <p class="text-sm font-semibold text-highlighted">
              Audience targeting
            </p>
            <p class="truncate text-xs text-muted">
              {{ data?.current === 'custom' ? 'Custom profile' : data?.personas.find(p => p.id === data?.current)?.label ?? '…' }}
            </p>
          </div>
          <div class="flex items-center gap-1">
            <UBadge
              color="warning"
              variant="subtle"
              size="sm"
              label="Demo · mock data"
            />
            <UButton
              icon="i-lucide-refresh-cw"
              color="neutral"
              variant="ghost"
              size="sm"
              aria-label="Refresh"
              @click="refresh()"
            />
            <UButton
              icon="i-lucide-x"
              color="neutral"
              variant="ghost"
              size="sm"
              aria-label="Close panel"
              @click="open = false"
            />
          </div>
        </div>
      </template>

      <UAlert
        v-if="error"
        class="m-4"
        color="error"
        variant="subtle"
        title="Audience data not available"
        :description="error.message"
      />
      <UTabs
        v-else-if="data"
        :items="tabs"
        size="sm"
        variant="link"
        :ui="{ list: 'sticky top-0 z-10 bg-default px-2', content: 'p-4' }"
      >
        <template #audience>
          <AudienceOverview :data="data" />
        </template>
        <template #signals>
          <AudienceSignals :data="data" />
        </template>
        <template #profile>
          <AudienceProfileBuilder
            :data="data"
            :saving="saving"
            @apply="apply"
          />
        </template>
        <template #browser>
          <AudienceBrowser />
        </template>
      </UTabs>
    </UCard>

    <UButton
      icon="i-lucide-radar"
      color="neutral"
      variant="solid"
      class="rounded-full shadow-lg"
      :aria-expanded="open"
      :label="`Audience · ${targeting}`"
      @click="open = !open"
    />
    <div
      ref="portal"
      class="dark text-default"
    />
    <!-- eslint-enable better-tailwindcss/no-unknown-classes -->
  </div>
</template>
