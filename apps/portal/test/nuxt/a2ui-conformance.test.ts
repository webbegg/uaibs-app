// Lean harness for the A2UI adapter conformance suite (v1.0,
// `test/fixtures/a2ui/adapter_conformance.yaml`). It runs the cases this
// adapter supports and skips the rest with a reason. The full reference
// harness is `_references/a2ui/typescript/renderers/react/tests/adapter_harness.tsx`.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { parse } from 'yaml'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { Catalog, MessageProcessor, createFunctionImplementation } from '@a2ui/web_core'
import { A2uiSurface, type A2uiFallbacks } from '~/a2ui'
import { nuxtUiBasicCatalog } from '~/a2ui/catalog/basic'
import { z } from '@uai/a2ui-catalog/zod'

type Json = null | boolean | number | string | Json[] | { [k: string]: Json }
interface Step {
  op: string
  messages?: Json[]
  targetNode?: string
  inputValue?: Json
  userActivation?: boolean
  [expectation: string]: unknown
}
interface Case { name: string, description?: string, catalogs?: unknown, strictMode?: boolean, steps: Step[] }
interface ViewNode { id: string, type?: string, state: string, text?: string, value?: string, children: ViewNode[], el: Element }

const cases = parse(readFileSync(resolve(process.cwd(), 'test/fixtures/a2ui/adapter_conformance.yaml'), 'utf8')) as Case[]

const SUPPORTED_OPS = new Set(['process_messages', 'user_input', 'user_gesture'])
const SUPPORTED_EXPECTATIONS = new Set(['expectViewTree', 'expectDataModel', 'expectActions', 'expectOutbound', 'expectSameViewIdentity'])
const SUPPORTED_VIEW_KEYS = new Set(['id', 'type', 'state', 'text', 'value', 'children'])
// Types a case may name on purpose to test fallbacks.
const INTENTIONALLY_UNKNOWN = new Set(['UnregisteredFutureWidget'])

const incrementCounter = createFunctionImplementation(
  { name: 'incrementCounter', returnType: 'void', schema: z.object({ path: z.string().optional(), step: z.any().optional() }) },
  (args: { path?: string, step?: unknown }, context) => {
    const path = args.path ?? '/counter'
    const step = typeof args.step === 'number' ? args.step : 1
    context.dataModel.set(path, Number(context.dataModel.get(path) ?? 0) + step)
  }
)

const harnessCatalog = new Catalog(
  nuxtUiBasicCatalog.id,
  '1.0',
  [...nuxtUiBasicCatalog.components.values()],
  [...nuxtUiBasicCatalog.functions.values(), incrementCounter]
)

// Fallbacks render markers so the harness can see pending and failed nodes.
const fallbacks: A2uiFallbacks = {
  pending: info => h('span', { 'data-a2ui-id': info.componentId, 'data-a2ui-state': 'pending' }),
  error: info => h('span', { 'data-a2ui-id': info.componentId, 'data-a2ui-state': info.error.type, 'data-a2ui-type': info.error.componentType })
}

function collect(value: unknown, visit: (key: string, v: unknown) => void): void {
  if (Array.isArray(value)) value.forEach(v => collect(v, visit))
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      visit(k, v)
      collect(v, visit)
    }
  }
}

function skipReason(c: Case): string | undefined {
  if (c.catalogs) return 'inline custom catalogs not supported by this harness yet'
  if (c.strictMode !== undefined) return 'strictMode not supported by this harness yet'
  for (const step of c.steps) {
    if (!SUPPORTED_OPS.has(step.op)) return `op ${step.op} not supported yet`
    if (step.op === 'user_gesture' && step.userActivation === false) return 'programmatic activation not supported yet'
    for (const key of Object.keys(step)) {
      if (key.startsWith('expect') && !SUPPORTED_EXPECTATIONS.has(key)) return `${key} not supported yet`
    }
    const types = new Set<string>()
    collect(step.messages, (k, v) => {
      if (k === 'component' && typeof v === 'string') types.add(v)
    })
    const missing = [...types].filter(t => !nuxtUiBasicCatalog.components.has(t) && !INTENTIONALLY_UNKNOWN.has(t))
    if (missing.length) return `components not implemented yet: ${missing.join(', ')}`
    let badKey: string | undefined
    collect(step.expectViewTree, (k) => {
      if (!SUPPORTED_VIEW_KEYS.has(k) && !/^\d+$/.test(k)) badKey ??= k
    })
    if (badKey) return `view-tree key ${badKey} not supported yet`
  }
  return undefined
}

function readTree(el: Element): ViewNode {
  const children: ViewNode[] = []
  const walk = (parent: Element) => {
    for (const child of parent.children) {
      if (child.hasAttribute('data-a2ui-id')) children.push(readTree(child))
      else walk(child)
    }
  }
  walk(el)
  // Content portalled elsewhere (an open Modal's dialog) is owned via aria-owns.
  for (const id of el.getAttribute('aria-owns')?.split(/\s+/) ?? []) {
    const owned = el.ownerDocument.getElementById(id)
    if (owned) walk(owned)
  }
  const type = el.getAttribute('data-a2ui-type') ?? undefined
  const input = el.matches('input, textarea') ? el as HTMLInputElement : el.querySelector('input, textarea') as HTMLInputElement | null
  return {
    id: el.getAttribute('data-a2ui-id')!,
    type,
    state: el.getAttribute('data-a2ui-state') ?? 'resolved',
    text: type === 'Text' ? el.textContent?.trim() : undefined,
    value: type === 'TextField' ? input?.value : undefined,
    children,
    el
  }
}

function project(actual: ViewNode, expected: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(expected)) {
    if (key === 'children') {
      const exp = expected.children as Record<string, unknown>[]
      out.children = actual.children.map((c, i) => project(c, exp[i] ?? {}))
    } else {
      out[key] = actual[key as keyof ViewNode]
    }
  }
  return out
}

function nodeAt(root: ViewNode, path: string): ViewNode | undefined {
  const parts = path.split('/').slice(1)
  let node: ViewNode | undefined = root
  for (let i = 0; i < parts.length; i += 2) node = node?.children[Number(parts[i + 1])]
  return node
}

// Replaces `{$match: "any"}` in `expected` with the actual value.
function withWildcards(expected: unknown, actual: unknown): unknown {
  if (expected && typeof expected === 'object' && !Array.isArray(expected)) {
    const e = expected as Record<string, unknown>
    if (e.$match === 'any') return actual
    const a = (actual ?? {}) as Record<string, unknown>
    return Object.fromEntries(Object.entries(e).map(([k, v]) => [k, withWildcards(v, a[k])]))
  }
  if (Array.isArray(expected)) return expected.map((v, i) => withWildcards(v, (actual as unknown[] | undefined)?.[i]))
  return expected
}

describe('A2UI adapter conformance (core/adapter_conformance.yaml, v1.0)', () => {
  for (const c of cases) {
    const reason = skipReason(c)
    const title = reason ? `${c.name} [skipped: ${reason}]` : c.name
    it.skipIf(!!reason)(title, async () => {
      const outbound: Record<string, unknown>[] = []
      const processor = new MessageProcessor([harnessCatalog], undefined, {
        unifiedOutbound: true,
        outboundListener: (msg) => {
          outbound.push(structuredClone(msg) as Record<string, unknown>)
        }
      })
      let wrapper: Awaited<ReturnType<typeof mountSuspended>> | undefined
      let previous: ViewNode | undefined
      try {
        for (const step of c.steps) {
          const before = outbound.length
          if (step.op === 'process_messages') processor.processMessages(step.messages as never)
          if (!wrapper) {
            const surface = processor.getSurface('adapter_surface')
            expect(surface, 'surface adapter_surface').toBeDefined()
            wrapper = await mountSuspended(A2uiSurface, { props: { surface: surface!, fallbacks } })
          }
          if (step.op === 'user_input') {
            const target = wrapper.find(`[data-a2ui-id="${step.targetNode}"]`)
            const tabs = target.findAll('[role="tab"]')
            // Tabs take the index of the tab to show; Reka selects on mousedown.
            if (tabs.length) await tabs[Number(step.inputValue)]!.trigger('mousedown', { button: 0 })
            else await wrapper.find(`[data-a2ui-id="${step.targetNode}"] input, input[data-a2ui-id="${step.targetNode}"]`).setValue(String(step.inputValue))
          }
          if (step.op === 'user_gesture') {
            const target = wrapper.find(`[data-a2ui-id="${step.targetNode}"]`)
            const button = target.element.matches('button') ? target : target.find('button')
            await button.trigger('click')
          }
          // Action dispatch resolves its context asynchronously: wait until
          // the expected messages arrive instead of relying on timing.
          const expectedSent = Math.max(
            (step.expectOutbound as unknown[] | undefined)?.length ?? 0,
            (step.expectActions as unknown[] | undefined)?.length ?? 0
          )
          await vi.waitFor(() => expect(outbound.length - before).toBeGreaterThanOrEqual(expectedSent))
          await flushPromises()
          await nextTick()

          const rootEl = wrapper.element.nodeType === 1 && (wrapper.element as Element).hasAttribute('data-a2ui-id')
            ? wrapper.element as Element
            : wrapper.find('[data-a2ui-id]').element
          const tree = readTree(rootEl)
          if (step.expectViewTree) {
            const expected = step.expectViewTree as Record<string, unknown>
            expect(project(tree, expected)).toEqual(expected)
          }
          if (step.expectSameViewIdentity) {
            expect(previous, 'expectSameViewIdentity needs a previous step').toBeDefined()
            for (const path of step.expectSameViewIdentity as string[]) {
              const before = nodeAt(previous!, path)?.el
              expect(before, `${path} in previous tree`).toBeDefined()
              expect(nodeAt(tree, path)?.el, `identity of ${path}`).toBe(before)
            }
          }
          if ('expectDataModel' in step) {
            expect(processor.getSurface('adapter_surface')!.dataModel.get('/')).toEqual(step.expectDataModel)
          }
          const sent = outbound.slice(before)
          if ('expectOutbound' in step) expect(sent).toEqual(withWildcards(step.expectOutbound, sent))
          if ('expectActions' in step) {
            const actions = sent.filter(m => m.action).map(m => m.action as Record<string, unknown>)
            const expected = step.expectActions as Record<string, unknown>[]
            // Compare only the fields each expected action names.
            const picked = actions.map((a, i) => Object.fromEntries(Object.keys(expected[i] ?? a).map(k => [k, a[k]])))
            expect(picked).toEqual(withWildcards(expected, picked))
          }
          previous = tree
        }
      } finally {
        wrapper?.unmount()
      }
    })
  }

  // Pinned exactly: a case that drifts into (or out of) the skip set fails
  // here. Update the list when a component or harness feature lands.
  it('runs exactly the supported cases', () => {
    const runnable = cases.filter(c => !skipReason(c)).map(c => c.name)
    expect(runnable).toEqual([
      'tree_hierarchy_declared_order',
      'single_message_v10_surface_render',
      'progressive_arrival_placeholder_upgrade_in_place',
      'dynamic_repeater_list_insert_delete_reorder_and_index',
      'two_way_binding_control_write_updates_dependents',
      'action_execution_event_vs_local_function_call',
      'tabs_switch_content',
      'modal_open_shows_content'
    ])
  })
})
