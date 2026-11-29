<script setup lang="ts">
// Demo control: pick which mock visitor the server personalises for.
// The server reads the `uaibs_persona` cookie (see server/utils/persona.ts).
const { data } = await useFetch('/api/personas')
const cookie = useCookie<string>('uaibs_persona', { path: '/', sameSite: 'lax' })

const items = computed(() => (data.value?.personas ?? []).map(p => ({ label: p.label, value: p.id, description: p.description })))

const selected = computed({
  get: () => data.value?.current,
  set: (id) => {
    if (!id || id === data.value?.current) return
    cookie.value = id
    // Full reload: the whole page is composed server-side for the persona.
    reloadNuxtApp({ force: true })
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
