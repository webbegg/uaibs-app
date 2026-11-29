import { afterEach, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import type { ComponentNode } from '@a2ui/web_core'
import A2uiButton from '~/a2ui/catalog/basic/A2uiButton.vue'

describe('A2uiButton', () => {
  afterEach(() => vi.restoreAllMocks())

  it('reports a rejected action instead of leaving an unhandled rejection', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const failure = new Error('context resolution failed')
    const w = await mountSuspended(A2uiButton, {
      props: {
        node: { componentId: 'buy' } as unknown as ComponentNode,
        props: { action: () => Promise.reject(failure) },
        buildChild: () => h('span'),
        a11y: {}
      }
    })
    await w.find('button').trigger('click')
    await flushPromises()
    expect(error).toHaveBeenCalledWith(expect.stringContaining('buy'), failure)
  })
})
