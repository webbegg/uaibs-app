import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, type PropType } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { Catalog, MessageProcessor, NodeResolver, type ActionPayload, type ComponentNode } from '@a2ui/web_core'
import { BASIC_FUNCTIONS, ButtonApi, ColumnApi, ListApi, TextApi, TextFieldApi } from '@a2ui/web_core/catalogs/basic/v1'
import { A2uiSurface, createVueComponent, type A2uiComponentProps, type BuildChild } from '~/a2ui'

// Minimal test implementations: plain elements, so the tests exercise the
// adapter and not Nuxt UI.
interface TestProps {
  text?: string
  children?: ComponentNode[]
  child?: ComponentNode
  action?: () => void
  value?: string
  setValue?: (v: string) => void
}

const baseProps = {
  node: { type: Object as PropType<ComponentNode>, required: true },
  props: { type: Object as PropType<TestProps>, required: true },
  buildChild: { type: Function as PropType<BuildChild>, required: true },
  a11y: { type: Object as PropType<Record<string, string | boolean>>, required: true }
} as const

const T = (render: (p: A2uiComponentProps<TestProps>) => ReturnType<typeof h>) =>
  defineComponent({ props: baseProps, setup: p => () => render(p as A2uiComponentProps<TestProps>) })

const catalog = new Catalog('urn:uaibs:test:basic', '1.0', [
  createVueComponent(TextApi, T(p => h('p', { 'data-id': p.node.componentId, ...p.a11y }, String(p.props.text ?? '')))),
  createVueComponent(ColumnApi, T(p => h('div', { 'data-id': p.node.componentId }, (p.props.children as ComponentNode[]).map(p.buildChild)))),
  createVueComponent(ListApi, T(p => h('ul', { 'data-id': p.node.componentId }, (p.props.children as ComponentNode[]).map(c => h('li', { key: c.instanceId }, p.buildChild(c)))))),
  createVueComponent(ButtonApi, T(p => h('button', { 'data-id': p.node.componentId, 'onClick': () => p.props.action?.() }, p.props.child ? p.buildChild(p.props.child) : undefined))),
  createVueComponent(TextFieldApi, T(p => h('input', { 'data-id': p.node.componentId, 'value': p.props.value ?? '', 'onInput': (e: Event) => p.props.setValue?.((e.target as HTMLInputElement).value) })))
], BASIC_FUNCTIONS)

const CAT = 'urn:uaibs:test:basic'

function load(components: unknown[], dataModel?: unknown) {
  const actions: ActionPayload[] = []
  const processor = new MessageProcessor([catalog], (a) => {
    actions.push(a)
  })
  processor.processMessages([{ version: '1.0', createSurface: { surfaceId: 's', catalogId: CAT, components, ...(dataModel ? { dataModel } : {}) } }] as never)
  return { processor, surface: processor.getSurface('s')!, actions }
}

const ids = (html: string) => [...html.matchAll(/data-id="([^"]+)"/g)].map(m => m[1])

describe('A2UI Vue adapter', () => {
  it('renders a single-message v1.0 surface as a tree in declared order', async () => {
    const { surface } = load([
      { id: 'root', component: 'Column', children: ['a', 'b'] },
      { id: 'a', component: 'Text', text: 'First' },
      { id: 'b', component: 'Text', text: { '@path': '/greeting' } }
    ], { greeting: 'Hola' })
    const w = await mountSuspended(A2uiSurface, { props: { surface } })
    expect(ids(w.html())).toEqual(['root', 'a', 'b'])
    expect(w.text()).toContain('First')
    expect(w.text()).toContain('Hola')
  })

  it('renders nothing for a child that has not arrived, then upgrades it in place', async () => {
    const { processor, surface } = load([
      { id: 'root', component: 'Column', children: ['a', 'late'] },
      { id: 'a', component: 'Text', text: 'A' }
    ])
    const w = await mountSuspended(A2uiSurface, { props: { surface } })
    expect(ids(w.html())).toEqual(['root', 'a'])
    const rootEl = w.find('[data-id="root"]').element
    processor.processMessages([{ version: '1.0', updateComponents: { surfaceId: 's', components: [{ id: 'late', component: 'Text', text: 'Late' }] } }] as never)
    await nextTick()
    expect(ids(w.html())).toEqual(['root', 'a', 'late'])
    expect(w.find('[data-id="root"]').element).toBe(rootEl)
  })

  it('expands template lists from the data model and follows array changes', async () => {
    const { processor, surface } = load([
      { id: 'root', component: 'List', children: { componentId: 'item', path: '/rooms' } },
      { id: 'item', component: 'Text', text: { '@path': 'name' } }
    ], { rooms: [{ name: 'Suite' }, { name: 'Double' }] })
    const w = await mountSuspended(A2uiSurface, { props: { surface } })
    expect(w.findAll('li').map(li => li.text())).toEqual(['Suite', 'Double'])
    processor.processMessages([{ version: '1.0', updateDataModel: { surfaceId: 's', path: '/rooms/2', value: { name: 'Family' } } }] as never)
    await nextTick()
    expect(w.findAll('li').map(li => li.text())).toEqual(['Suite', 'Double', 'Family'])
  })

  it('writes user input through the binding and updates observers', async () => {
    const { surface } = load([
      { id: 'root', component: 'Column', children: ['field', 'echo'] },
      { id: 'field', component: 'TextField', label: 'Name', value: { '@path': '/name' } },
      { id: 'echo', component: 'Text', text: { '@path': '/name' } }
    ], { name: '' })
    const w = await mountSuspended(A2uiSurface, { props: { surface } })
    await w.find('input').setValue('Ana')
    expect(surface.dataModel.get('/name')).toBe('Ana')
    expect(w.find('[data-id="echo"]').text()).toBe('Ana')
  })

  it('dispatches an event action with its context resolved', async () => {
    const { surface, actions } = load([
      { id: 'root', component: 'Button', child: 'label', action: { event: { name: 'selectRoom', context: { roomId: { '@path': '/roomId' } } } } },
      { id: 'label', component: 'Text', text: 'Book' }
    ], { roomId: 'rm_1' })
    const w = await mountSuspended(A2uiSurface, { props: { surface } })
    await w.find('button').trigger('click')
    await nextTick()
    expect(actions).toHaveLength(1)
    expect(actions[0]).toMatchObject({ name: 'selectRoom', sourceComponentId: 'root', context: { roomId: 'rm_1' } })
  })

  it('maps @accessibility to aria attributes', async () => {
    const { surface } = load([
      { 'id': 'root', 'component': 'Text', 'text': 'x', '@accessibility': { label: 'Greeting', hidden: true } }
    ])
    const w = await mountSuspended(A2uiSurface, { props: { surface } })
    const p = w.find('p')
    expect(p.attributes('aria-label')).toBe('Greeting')
    expect(p.attributes('aria-hidden')).toBe('true')
  })

  it('renders unknown types as nothing by default, or via the error fallback', async () => {
    const comps = [
      { id: 'root', component: 'Column', children: ['ok', 'bad'] },
      { id: 'ok', component: 'Text', text: 'OK' },
      { id: 'bad', component: 'NoSuchThing' }
    ]
    const plain = await mountSuspended(A2uiSurface, { props: { surface: load(comps).surface } })
    expect(ids(plain.html())).toEqual(['root', 'ok'])
    const withFallback = await mountSuspended(A2uiSurface, {
      props: {
        surface: load(comps).surface,
        fallbacks: { error: info => h('em', `${info.error.type}:${info.componentId}<${info.parentComponentType}`) }
      }
    })
    expect(withFallback.find('em').text()).toBe('unknown-type:bad<Column')
  })

  it('disposes its node resolver on unmount', async () => {
    const { surface } = load([{ id: 'root', component: 'Text', text: 'x' }])
    const disposed: NodeResolver[] = []
    const original = NodeResolver.prototype.dispose
    NodeResolver.prototype.dispose = function (this: NodeResolver) {
      disposed.push(this)
      return original.call(this)
    }
    try {
      const w = await mountSuspended(A2uiSurface, { props: { surface } })
      w.unmount()
      expect(disposed).toHaveLength(1)
      expect(disposed[0]!.disposed).toBe(true)
    } finally {
      NodeResolver.prototype.dispose = original
    }
  })
})
