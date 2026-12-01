import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { MessageProcessor, type ActionPayload } from '@a2ui/web_core'
import { basicCatalog } from '@a2ui/web_core/catalogs/basic/v1'
import { A2uiSurface } from '#a2ui'
import { nuxtUiBasicCatalog } from '#a2ui/catalog/basic'
import eventDetail from '#dev-ui/a2ui/examples/event-detail.json'

function loadEventDetail() {
  const actions: ActionPayload[] = []
  const processor = new MessageProcessor([nuxtUiBasicCatalog], (a) => {
    actions.push(a)
  })
  processor.processMessages(eventDetail.messages as never)
  return { processor, actions, surface: processor.getSurface('gallery-event-detail')! }
}

describe('Nuxt UI basic catalog', () => {
  it('uses the standard basic catalog id so agents targeting it match', () => {
    expect(nuxtUiBasicCatalog.id).toBe(basicCatalog.id)
    expect(nuxtUiBasicCatalog.protocolVersion).toBe('1.0')
  })

  it('renders the v1.0 event-detail example with bound and formatted values', async () => {
    const { surface } = loadEventDetail()
    const w = await mountSuspended(A2uiSurface, { props: { surface } })
    const text = w.text()
    expect(text).toContain('Product Launch Meeting')
    expect(text).toContain('Conference Room A, Building 2')
    expect(text).toMatch(/Dec 19/)
    expect(w.findAll('button').map(b => b.text())).toEqual(['Accept', 'Decline'])
    expect(w.find('[data-a2ui-type="Card"]').exists()).toBe(true)
    expect(w.find('[data-a2ui-type="Icon"]').exists()).toBe(true)
  })

  it('round-trips an action: click dispatches it and an agent reply updates the surface', async () => {
    const { processor, actions, surface } = loadEventDetail()
    const w = await mountSuspended(A2uiSurface, { props: { surface } })
    await w.findAll('button')[0]!.trigger('click')
    await nextTick()
    expect(actions.map(a => a.name)).toEqual(['accept'])
    processor.processMessages([{ version: '1.0', updateDataModel: { surfaceId: 'gallery-event-detail', path: '/title', value: 'Accepted: Product Launch Meeting' } }] as never)
    await nextTick()
    expect(w.text()).toContain('Accepted: Product Launch Meeting')
  })
})
