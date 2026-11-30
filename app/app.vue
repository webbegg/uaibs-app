<script setup lang="ts">
useHead({
  meta: [
    { name: 'viewport', content: 'width=device-width, initial-scale=1' }
  ],
  link: [
    { rel: 'icon', href: '/favicon.ico' }
  ],
  htmlAttrs: {
    lang: 'en'
  }
})

const title = 'UAI Hotels · Book direct'
const description = 'Book your stay directly with UAI Hotels.'

useSeoMeta({
  title,
  description,
  ogTitle: title,
  ogDescription: description
})

const year = new Date().getFullYear()
</script>

<template>
  <UApp>
    <UHeader
      :toggle="false"
      class="border-none bg-(--app-body)/80 backdrop-blur"
      :ui="{ container: 'max-w-7xl' }"
    >
      <template #left>
        <NuxtLink
          to="/"
          aria-label="UAI Hotels, home"
          data-header-start
          class="focus-visible:outline-3 outline-primary/25 rounded-md"
        >
          <AppLogo />
        </NuxtLink>
      </template>
    </UHeader>

    <UMain>
      <NuxtPage />
    </UMain>

    <footer class="mt-16 border-t border-default">
      <UContainer class="flex max-w-7xl flex-wrap items-center justify-between gap-2 py-5 text-xs text-muted">
        <p>© {{ year }} UAI Hotels</p>
        <p>UAI Booking System</p>
      </UContainer>
    </footer>

    <!-- Demo only: who the page targets, and pick or build the visitor profile. -->
    <AudiencePanel v-if="$config.public.personaSwitcher" />
  </UApp>
</template>
