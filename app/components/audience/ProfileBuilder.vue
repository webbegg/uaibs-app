<script setup lang="ts">
import type { AudienceData } from './Panel.vue'
import type { PersonalizationInput } from '#shared/profile/schema'
import { DRAFT_TEMPLATES, draftFromInput, inputFromDraft, type ProfileDraft } from '#shared/profile/draft'

const props = defineProps<{ data: AudienceData, saving: boolean }>()
const emit = defineEmits<{ apply: [body: { persona: string } | { profile: PersonalizationInput }] }>()

const draft = ref<ProfileDraft>(draftFromInput(props.data.profile as PersonalizationInput))
const startFrom = (d: ProfileDraft) => (draft.value = d)

const regionName = new Intl.DisplayNames(['en'], { type: 'region' })
const languageName = new Intl.DisplayNames(['en'], { type: 'language' })
const MARKETS = ['ES', 'DE', 'FR', 'GB', 'IT', 'NL', 'BE', 'PT', 'IE', 'CH', 'AT', 'SE', 'NO', 'DK', 'PL', 'US', 'MX', 'AR']
const LOCALES = ['en-GB', 'en-US', 'en-IE', 'es-ES', 'de-DE', 'fr-FR', 'it-IT', 'nl-NL', 'pt-PT', 'sv-SE', 'pl-PL']
const markets = MARKETS.map(c => ({ label: `${regionName.of(c)} (${c})`, value: c }))
const locales = LOCALES.map(l => ({ label: `${languageName.of(l)} (${l})`, value: l }))
const devices = ['mobile', 'tablet', 'desktop'].map(v => ({ label: v, value: v }))
const referrers = ['none', 'search', 'ad', 'meta', 'social', 'email', 'direct'].map(v => ({ label: v === 'none' ? 'none (no referrer)' : v, value: v }))
// Select items cannot have an empty value, so "none" stands for the draft's ''.
const NONE = 'none'
const hotels = computed(() => [{ label: 'Any (no hotel picked)', value: NONE }, ...props.data.hotels.map(h => ({ label: h.name, value: h.id }))])
const purposes = [NONE, 'family', 'couple', 'business', 'solo', 'group'].map(v => ({ label: v === NONE ? 'not inferred' : v, value: v }))
const orNone = <T extends string>(get: () => T | '', set: (v: T | '') => void) => computed({
  get: () => get() || NONE,
  set: (v: string) => set(v === NONE ? '' : v as T)
})
const searchHotel = orNone(() => draft.value.search.hotelId, v => (draft.value.search.hotelId = v))
const stayHotel = orNone(() => draft.value.network.stayHotelId, v => (draft.value.network.stayHotelId = v))
const purpose = orNone(() => draft.value.network.tripPurpose, v => (draft.value.network.tripPurpose = v))
const tiers = ['none', 'member', 'silver', 'gold'].map(v => ({ label: v, value: v }))
const spend = ['value', 'mid', 'premium'].map(v => ({ label: v, value: v }))
const plans = [{ label: 'Flexible', value: 'flex' }, { label: 'Non-refundable', value: 'non-refundable' }]

const childAges = computed({
  get: () => draft.value.search.childAges.map(String),
  set: tags => (draft.value.search.childAges = tags.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 17))
})

function useRequestContext() {
  const ctx = props.data.request.ctx
  Object.assign(draft.value, {
    ...(ctx.locale && { locale: ctx.locale }),
    ...(ctx.market && { market: ctx.market }),
    ...(ctx.city && { city: ctx.city }),
    ...(ctx.device && { device: ctx.device }),
    ...(ctx.referrer && { referrer: ctx.referrer.kind, campaign: ctx.referrer.utm?.utm_campaign ?? '' })
  })
}

const applyCustom = () => emit('apply', { profile: inputFromDraft(draft.value) })
</script>

<template>
  <div class="space-y-5">
    <section aria-labelledby="profile-presets">
      <h3
        id="profile-presets"
        class="text-xs font-medium tracking-wide text-muted uppercase"
      >
        Predefined profiles
      </h3>
      <ul class="mt-2 space-y-1.5">
        <li
          v-for="p in data.personas"
          :key="p.id"
          class="flex items-start justify-between gap-2 rounded-md border border-default p-2"
          :class="{ 'border-primary': p.id === data.current }"
        >
          <div class="min-w-0">
            <p class="text-sm font-medium text-highlighted">
              {{ p.label }}
            </p>
            <p class="text-xs text-muted">
              {{ p.description }}
            </p>
          </div>
          <UButton
            size="xs"
            :variant="p.id === data.current ? 'soft' : 'outline'"
            :label="p.id === data.current ? 'Active' : 'Use'"
            :disabled="p.id === data.current || saving"
            @click="emit('apply', { persona: p.id })"
          />
        </li>
      </ul>
    </section>

    <section aria-labelledby="profile-builder">
      <div class="flex items-center justify-between gap-2">
        <h3
          id="profile-builder"
          class="text-xs font-medium tracking-wide text-muted uppercase"
        >
          Custom profile
        </h3>
        <UDropdownMenu
          :items="[
            [{ label: 'Current profile', onSelect: () => startFrom(draftFromInput(data.profile as PersonalizationInput)) }],
            DRAFT_TEMPLATES.map(t => ({ label: t.label, description: t.description, onSelect: () => startFrom(t.draft()) })),
            [{ label: 'Use this request\'s context', icon: 'i-lucide-globe', onSelect: useRequestContext }]
          ]"
          :content="{ align: 'end' }"
        >
          <UButton
            size="xs"
            color="neutral"
            variant="outline"
            trailing-icon="i-lucide-chevron-down"
            label="Start from"
          />
        </UDropdownMenu>
      </div>

      <fieldset class="mt-3 grid grid-cols-2 gap-3">
        <legend class="col-span-2 mb-1 text-sm font-medium text-highlighted">
          Visit context
        </legend>
        <UFormField label="Country">
          <USelect
            v-model="draft.market"
            :items="markets"
            class="w-full"
          />
        </UFormField>
        <UFormField label="Language">
          <USelect
            v-model="draft.locale"
            :items="locales"
            class="w-full"
          />
        </UFormField>
        <UFormField label="City">
          <UInput
            v-model="draft.city"
            class="w-full"
          />
        </UFormField>
        <UFormField label="Device">
          <USelect
            v-model="draft.device"
            :items="devices"
            class="w-full"
          />
        </UFormField>
        <UFormField label="Referrer">
          <USelect
            v-model="draft.referrer"
            :items="referrers"
            class="w-full"
          />
        </UFormField>
        <UFormField
          label="Campaign"
          hint="utm_campaign"
        >
          <UInput
            v-model="draft.campaign"
            :disabled="draft.referrer === 'none'"
            placeholder="family-resort-mallorca"
            class="w-full"
          />
        </UFormField>
        <UFormField label="Local time">
          <UInput
            v-model="draft.localTime"
            type="datetime-local"
            class="w-full"
          />
        </UFormField>
        <UFormField label="UTC offset">
          <UInput
            v-model="draft.utcOffset"
            placeholder="+01:00"
            class="w-full"
          />
        </UFormField>
      </fieldset>

      <fieldset class="mt-4 grid grid-cols-2 gap-3">
        <legend class="col-span-2 mb-1 flex items-center gap-2 text-sm font-medium text-highlighted">
          <USwitch
            v-model="draft.search.enabled"
            size="sm"
            aria-label="Has searched"
          />
          Search on this visit
        </legend>
        <template v-if="draft.search.enabled">
          <UFormField
            label="Hotel"
            class="col-span-2"
          >
            <USelect
              v-model="searchHotel"
              :items="hotels"
              class="w-full"
            />
          </UFormField>
          <UFormField label="Check-in">
            <UInput
              v-model="draft.search.checkIn"
              type="date"
              class="w-full"
            />
          </UFormField>
          <UFormField label="Nights">
            <UInputNumber
              v-model="draft.search.nights"
              :min="1"
              :max="30"
              class="w-full"
            />
          </UFormField>
          <UFormField label="Adults">
            <UInputNumber
              v-model="draft.search.adults"
              :min="1"
              :max="8"
              class="w-full"
            />
          </UFormField>
          <UFormField
            label="Children's ages"
            hint="0–17, Enter"
          >
            <UInputTags
              v-model="childAges"
              class="w-full"
            />
          </UFormField>
        </template>
      </fieldset>

      <div
        v-if="draft.viewed.length"
        class="mt-3 flex items-center justify-between gap-2 text-xs text-muted"
      >
        <span>Viewed on this visit: {{ draft.viewed.map(v => v.id).join(', ') }}</span>
        <UButton
          size="xs"
          color="neutral"
          variant="link"
          label="Clear"
          @click="draft.viewed = []"
        />
      </div>

      <fieldset class="mt-4 grid grid-cols-2 gap-3">
        <legend class="col-span-2 mb-1 flex items-center gap-2 text-sm font-medium text-highlighted">
          <USwitch
            v-model="draft.network.enabled"
            size="sm"
            aria-label="Has a network profile"
          />
          Network profile (known guest)
        </legend>
        <template v-if="draft.network.enabled">
          <USwitch
            v-model="draft.network.personalization"
            label="Personalisation consent"
            class="col-span-2"
          />
          <USwitch
            v-model="draft.network.crossSite"
            label="Cross-brand consent"
            class="col-span-2"
          />
          <UFormField label="Past stays">
            <UInputNumber
              v-model="draft.network.stays"
              :min="0"
              :max="10"
              class="w-full"
            />
          </UFormField>
          <UFormField label="At hotel">
            <USelect
              v-model="stayHotel"
              :items="hotels"
              class="w-full"
            />
          </UFormField>
          <UFormField label="Nights per stay">
            <UInputNumber
              v-model="draft.network.stayNights"
              :min="1"
              :max="30"
              class="w-full"
            />
          </UFormField>
          <UFormField label="Party (adults + children)">
            <div class="flex gap-1">
              <UInputNumber
                v-model="draft.network.stayAdults"
                :min="1"
                :max="8"
                aria-label="Adults per stay"
              />
              <UInputNumber
                v-model="draft.network.stayChildren"
                :min="0"
                :max="6"
                aria-label="Children per stay"
              />
            </div>
          </UFormField>
          <UFormField label="Trip purpose">
            <USelect
              v-model="purpose"
              :items="purposes"
              class="w-full"
            />
          </UFormField>
          <UFormField label="Lead time (days)">
            <UInputNumber
              :model-value="draft.network.leadTimeDays ?? undefined"
              :min="0"
              :max="365"
              placeholder="not inferred"
              class="w-full"
              @update:model-value="v => (draft.network.leadTimeDays = v ?? null)"
            />
          </UFormField>
          <UFormField label="Loyalty tier">
            <USelect
              v-model="draft.network.loyaltyTier"
              :items="tiers"
              class="w-full"
            />
          </UFormField>
          <UFormField label="Spend tier">
            <USelect
              v-model="draft.network.spendTier"
              :items="spend"
              class="w-full"
            />
          </UFormField>
          <UFormField label="Rate plan">
            <USelect
              v-model="draft.network.ratePlan"
              :items="plans"
              class="w-full"
            />
          </UFormField>
          <UFormField
            label="Interests"
            hint="Enter"
          >
            <UInputTags
              v-model="draft.network.interests"
              placeholder="spa, coworking…"
              class="w-full"
            />
          </UFormField>
        </template>
      </fieldset>

      <div class="sticky bottom-0 mt-4 flex justify-end bg-default py-2">
        <UButton
          icon="i-lucide-wand-sparkles"
          label="Apply custom profile"
          :loading="saving"
          @click="applyCustom"
        />
      </div>
    </section>
  </div>
</template>
