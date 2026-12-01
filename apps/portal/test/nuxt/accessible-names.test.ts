import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { A2uiSurface } from '#a2ui'
import { createPageSession } from '#storefront-ui/a2ui-page/page-session'
import { PERSONA_SURFACES } from '@uai/storefront'

// Browser agents without WebMCP, and screen readers, find a control by its
// accessible name: a control without one cannot be found, only clicked blind.

const CONTROLS = 'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="link"], [role="tab"], [role="checkbox"], [role="combobox"], [role="option"], [role="menuitem"], [role="switch"], [role="slider"], [role="spinbutton"]'

/** A simplified accessible name: enough to tell named from unnamed. */
function accessibleName(el: Element): string {
  const byIds = el.getAttribute('aria-labelledby')?.split(/\s+/).map(id => el.ownerDocument.getElementById(id)?.textContent ?? '').join(' ')
  const label = el.id ? el.ownerDocument.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.textContent : undefined
  return [el.getAttribute('aria-label'), byIds, label, el.closest('label')?.textContent, el.getAttribute('title'), el.getAttribute('placeholder'), el.textContent]
    .find(text => text?.trim())?.trim() ?? ''
}

function render(messages: unknown[]) {
  const session = createPageSession({ post: async () => ({ handled: true, messages: [] }), onClientAction: () => {}, onError: () => {} })
  session.show(messages)
  return mountSuspended(defineComponent(() => () => h(A2uiSurface, { surface: session.surface.value! })))
}

describe('accessible names', () => {
  it('tells an icon-only control from a named one', () => {
    document.body.innerHTML = '<button id="a"><svg></svg></button><button aria-label="Close"><svg></svg></button><label for="d">Dates</label><input id="d"><span id="g">Guests</span><div role="button" aria-labelledby="g"></div>'
    expect([...document.body.querySelectorAll(CONTROLS)].map(accessibleName)).toEqual(['', 'Close', 'Dates', 'Guests'])
    document.body.innerHTML = ''
  })

  for (const [persona, surface] of Object.entries(PERSONA_SURFACES)) {
    it(`names every control on the ${persona} page`, async () => {
      const w = await render(surface().messages)
      await flushPromises()
      const controls = [...w.element.querySelectorAll(CONTROLS)]
      expect(controls.length).toBeGreaterThan(0)
      const unnamed = controls.filter(el => !accessibleName(el)).map(el => el.outerHTML.slice(0, 160))
      expect(unnamed).toEqual([])
      w.unmount()
    })
  }
})
