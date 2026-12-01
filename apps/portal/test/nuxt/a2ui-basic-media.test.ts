import { describe, expect, it } from 'vitest'
import { h, nextTick } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { MessageProcessor } from '@a2ui/web_core'
import { basicCatalog } from '@a2ui/web_core/catalogs/basic/v1'
import { A2uiSurface, type A2uiFallbacks } from '#a2ui'
import { nuxtUiBasicCatalog } from '#a2ui/catalog/basic'
import movieCard from '#dev-ui/a2ui/examples/movie-card.json'
import recipeCard from '#dev-ui/a2ui/examples/recipe-card.json'

const SURFACE = 'media'

function surfaceWith(components: Array<Record<string, unknown>>, data: Record<string, unknown> = {}) {
  const processor = new MessageProcessor([nuxtUiBasicCatalog], () => {})
  processor.processMessages([
    { version: '1.0', createSurface: { surfaceId: SURFACE, catalogId: basicCatalog.id } },
    { version: '1.0', updateDataModel: { surfaceId: SURFACE, path: '/', value: data } },
    { version: '1.0', updateComponents: { surfaceId: SURFACE, components } }
  ] as never)
  return processor.getSurface(SURFACE)!
}
const mount = (components: Array<Record<string, unknown>>, data?: Record<string, unknown>) =>
  mountSuspended(A2uiSurface, { props: { surface: surfaceWith(components, data) } })

describe('basic catalog: Image', () => {
  it('shows a bound image with its description as alt text', async () => {
    const w = await mount(
      [{ id: 'root', component: 'Image', url: { '@path': '/photo' }, description: 'The pool at dusk', variant: 'header', fit: 'cover' }],
      { photo: 'https://images.pexels.com/photos/1/pool.jpeg' }
    )
    const img = w.find('[data-a2ui-type="Image"] img, img[data-a2ui-type="Image"]')
    expect(img.attributes('src')).toBe('https://images.pexels.com/photos/1/pool.jpeg')
    expect(img.attributes('alt')).toBe('The pool at dusk')
    expect(img.attributes('loading')).toBe('lazy')
  })

  it('shows nothing for an unsafe URL', async () => {
    const w = await mount([{ id: 'root', component: 'Image', url: 'javascript:alert(1)' }])
    expect(w.find('img').exists()).toBe(false)
  })
})

describe('basic catalog: Video', () => {
  it('plays only on request, with controls and its poster', async () => {
    const w = await mount([{ id: 'root', component: 'Video', url: '/videos/tour.mp4', posterUrl: '/images/tour.jpg' }])
    const video = w.find('video')
    expect(video.attributes('src')).toBe('/videos/tour.mp4')
    expect(video.attributes('poster')).toBe('/images/tour.jpg')
    expect(video.attributes()).toHaveProperty('controls')
    expect(video.attributes()).not.toHaveProperty('autoplay')
    // Nothing is fetched from the agent's host until the visitor plays it.
    expect(video.attributes('preload')).toBe('none')
  })

  it('drops an unsafe poster and shows nothing for an unsafe video', async () => {
    const poster = await mount([{ id: 'root', component: 'Video', url: '/v.mp4', posterUrl: 'javascript:x' }])
    expect(poster.find('video').attributes('poster')).toBeUndefined()
    const video = await mount([{ id: 'root', component: 'Video', url: 'data:video/mp4,AAAA' }])
    expect(video.find('video').exists()).toBe(false)
  })
})

describe('basic catalog: Tabs', () => {
  it('shows bound titles and the selected tab\'s child', async () => {
    const w = await mount([
      { id: 'root', component: 'Tabs', tabs: [{ title: { '@path': '/first' }, child: 'a' }, { title: 'Second', child: 'b' }] },
      { id: 'a', component: 'Text', text: 'Content A' },
      { id: 'b', component: 'Text', text: 'Content B' }
    ], { first: 'First' })
    expect(w.findAll('[role="tab"]').map(t => t.text())).toEqual(['First', 'Second'])
    expect(w.text()).toContain('Content A')
    expect(w.text()).not.toContain('Content B')
    await w.findAll('[role="tab"]')[1]!.trigger('mousedown', { button: 0 })
    await nextTick()
    expect(w.text()).toContain('Content B')
  })
})

describe('basic catalog: Modal', () => {
  it('shows the trigger and opens the content on click', async () => {
    const w = await mount([
      { id: 'root', component: 'Modal', trigger: 'open', content: 'body' },
      { id: 'open', component: 'Button', child: 'label', action: { event: { name: 'noop' } } },
      { id: 'label', component: 'Text', text: 'Show details' },
      { id: 'body', component: 'Text', text: 'Details inside' }
    ])
    expect(w.text()).toContain('Show details')
    expect(document.body.textContent).not.toContain('Details inside')
    await w.find('button').trigger('click')
    await new Promise(r => setTimeout(r, 0))
    // Portalled to the body, and owned by the Modal node.
    const owns = w.find('[data-a2ui-type="Modal"]').attributes('aria-owns')
    const dialog = document.getElementById(owns!)
    expect(dialog?.getAttribute('role')).toBe('dialog')
    expect(w.element.contains(dialog)).toBe(false)
    expect(dialog?.textContent).toContain('Details inside')
    // Without a label there is no title, but the close button stays visible.
    const close = dialog?.querySelector('[data-slot="close"]')
    expect(close).not.toBeNull()
    expect(close?.closest('.sr-only')).toBeNull()
  })
})

describe('upstream v1.0 examples using them', () => {
  const failed: A2uiFallbacks = {
    error: info => h('span', { 'data-failed': `${info.componentId}: ${info.error.type}` })
  }
  it.each([
    ['movie-card', movieCard, ['Image', 'Video', 'Modal']],
    ['recipe-card', recipeCard, ['Image', 'Tabs']]
  ] as const)('%s renders with no failed node', async (_, example, types) => {
    const processor = new MessageProcessor([nuxtUiBasicCatalog], () => {})
    processor.processMessages(example.messages as never)
    const surfaceId = (example.messages[0] as { createSurface: { surfaceId: string } }).createSurface.surfaceId
    const w = await mountSuspended(A2uiSurface, { props: { surface: processor.getSurface(surfaceId)!, fallbacks: failed } })
    expect(w.findAll('[data-failed]').map(f => f.attributes('data-failed'))).toEqual([])
    // Open any dialog: its content (the trailer Video) mounts then.
    const trigger = w.find('[data-a2ui-type="Modal"] button')
    if (trigger.exists()) {
      await trigger.trigger('click')
      await new Promise(r => setTimeout(r, 0))
      expect(document.querySelectorAll('[data-failed]')).toHaveLength(0)
    }
    // In the surface, or in the dialog portalled to the body.
    const rendered = (selector: string) => w.find(selector).exists() || !!document.querySelector(selector)
    for (const type of types) expect(rendered(`[data-a2ui-type="${type}"]`), type).toBe(true)
    w.unmount()
  })
})

it('the catalog implements Image, Video, Tabs and Modal', () => {
  for (const name of ['Image', 'Video', 'Tabs', 'Modal']) expect(nuxtUiBasicCatalog.components.has(name), name).toBe(true)
})
