<script setup lang="ts">
import BookingPage from '#storefront-ui/pages/index.vue'
import { modelContextOf, type ModelContext } from '#webmcp/adapter'
import { createDemoAgent, createDemoModelContext, type StepStatus } from '../../webmcp/demo-agent'

// Demo page: a scripted stand-in for the visitor's browser agent books on the
// real personalized page through its WebMCP tools, one visible step at a time.
// The page shows the agent's activity and its Undo, and the booking still
// needs the visitor's click. Demo only: not found when the persona switcher is off.
if (!useRuntimeConfig().public.personaSwitcher) {
  throw createError({ statusCode: 404, statusMessage: 'Page not found', fatal: true })
}

const doc = (import.meta.client ? document : undefined) as (Document & { modelContext?: ModelContext }) | undefined
// A browser with WebMCP keeps its own agent; the demo only fills in where there is none.
const hasNative = import.meta.client && !!modelContextOf()
const mc = createDemoModelContext()
// Installed before the booking page mounts, so its tools register here.
if (doc && !hasNative) doc.modelContext = mc
// Shown only after mount: the server cannot know, so both render the demo first.
const nativeWebMcp = ref(false)
onMounted(() => (nativeWebMcp.value = hasNative))
onBeforeUnmount(() => {
  if (doc?.modelContext === mc) delete doc.modelContext
})

const agent = createDemoAgent(mc)
const ready = computed(() => mc.tools.value.size > 0)
const finished = computed(() => agent.steps.value.every(s => s.status === 'done') || agent.steps.value.some(s => s.status === 'failed'))

async function runAll() {
  while (await agent.next());
}
const restart = () => reloadNuxtApp()

const ICONS: Record<StepStatus, string> = {
  pending: 'i-lucide-circle',
  running: 'i-lucide-loader-circle',
  done: 'i-lucide-circle-check',
  failed: 'i-lucide-circle-x'
}
const COLORS: Record<StepStatus, string> = {
  pending: 'text-muted',
  running: 'text-primary animate-spin',
  done: 'text-success',
  failed: 'text-error'
}
</script>

<template>
  <div class="grid gap-4 lg:grid-cols-[1fr_22rem]">
    <BookingPage />
    <!-- First on narrow screens, so the steps stay in view above the long page. -->
    <aside class="order-first px-4 pt-4 lg:order-none lg:sticky lg:top-4 lg:self-start lg:pe-4 lg:pt-8">
      <UCard data-part="demo-agent">
        <template #header>
          <div class="flex items-center gap-2 font-semibold">
            <UIcon
              name="i-lucide-bot"
              class="size-5"
            />
            Demo agent
          </div>
          <p class="mt-1 text-sm text-muted">
            A scripted agent using the page's WebMCP tools. The booking still waits for your click.
          </p>
        </template>

        <UAlert
          v-if="nativeWebMcp"
          color="info"
          variant="subtle"
          title="Your browser has WebMCP"
          description="The page's tools are registered with your browser's agent; use it instead of this demo."
        />
        <ol
          v-else
          class="space-y-3"
        >
          <li
            v-for="step in agent.steps.value"
            :key="step.tool"
            :data-step="step.tool"
            :data-status="step.status"
            class="flex gap-2"
          >
            <UIcon
              :name="ICONS[step.status]"
              :class="['mt-0.5 size-4 shrink-0', COLORS[step.status]]"
            />
            <div class="min-w-0 text-sm">
              <div class="font-medium">
                {{ step.label }}
              </div>
              <code class="text-xs text-muted">{{ step.tool }}</code>
              <div
                v-if="step.detail"
                :class="['text-xs', step.status === 'failed' ? 'text-error' : 'text-toned']"
              >
                {{ step.detail }}
              </div>
            </div>
          </li>
        </ol>

        <template
          v-if="!nativeWebMcp"
          #footer
        >
          <div class="flex flex-wrap gap-2">
            <UButton
              data-part="demo-next"
              icon="i-lucide-step-forward"
              label="Next step"
              :disabled="!ready || finished"
              :loading="agent.running.value"
              @click="agent.next()"
            />
            <UButton
              data-part="demo-run"
              icon="i-lucide-play"
              color="neutral"
              variant="outline"
              label="Run all"
              :disabled="!ready || finished || agent.running.value"
              @click="runAll"
            />
            <UButton
              icon="i-lucide-rotate-ccw"
              color="neutral"
              variant="ghost"
              label="Restart"
              @click="restart"
            />
          </div>
        </template>
      </UCard>
    </aside>
  </div>
</template>
