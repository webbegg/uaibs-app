import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import AppLogo from '#layer-ui/components/AppLogo.vue'

describe('nuxt test environment', () => {
  it('mounts an app component with Nuxt UI available', async () => {
    const wrapper = await mountSuspended(AppLogo)
    expect(wrapper.html()).toContain('<svg')
  })
})
