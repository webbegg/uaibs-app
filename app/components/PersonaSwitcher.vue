<script setup lang="ts">
// Demo control: pick which mock visitor the server personalises for.
// The server reads the `uaibs_persona` cookie (see server/utils/persona.ts).
const personaQuery = usePersonaQuery()
const { data } = await useFetch('/api/personas', { query: personaQuery })
const cookie = useCookie<string>('uaibs_persona', { path: '/', sameSite: 'lax' })

// A `?persona=` in the URL becomes the remembered choice.
if (personaQuery.value.persona && data.value?.current) cookie.value = data.value.current

const items = computed(() => (data.value?.personas ?? []).map(p => ({ label: p.label, value: p.id as string, description: p.description })))

const selected = computed<string | undefined>({
  get: () => data.value?.current,
  set: (id) => {
    if (!id || id === data.value?.current) return
    cookie.value = id
    // Full reload without `?persona=`, so the new cookie decides; the page is
    // composed server-side for the persona.
    const url = new URL(window.location.href)
    url.searchParams.delete('persona')
    window.location.assign(url.toString())
  }
})
</script>

<template>
  <USelect
    v-if="items.length"
    v-model="selected"
    :items="items"
    icon="i-lucide-user-round-search"
    aria-label="Demo persona"
    class="w-56"
    size="sm"
  />
</template>
