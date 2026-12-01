import { describe, expect, it, vi } from 'vitest'
import { ResolvedBinding, WritableBinding, isComponentNode } from '@a2ui/web_core'
import { toViewProps } from '../../app/a2ui/binding/view-props'

describe('toViewProps', () => {
  it('unwraps read-only bindings to their value and adds a no-op setter', () => {
    const view = toViewProps({ text: new ResolvedBinding('hello') })
    expect(view.text).toBe('hello')
    expect(typeof view.setText).toBe('function')
  })

  it('exposes writable bindings as value + set<Key>', () => {
    const set = vi.fn()
    const view = toViewProps({ value: new WritableBinding('a', set, '/name') })
    expect(view.value).toBe('a');
    (view.setValue as (v: unknown) => void)('b')
    expect(set).toHaveBeenCalledWith('b')
  })

  it('unwraps bindings nested in arrays and plain objects', () => {
    const view = toViewProps({
      'list': [new ResolvedBinding(1), 2],
      '@accessibility': { label: new ResolvedBinding('Close') }
    })
    expect(view.list).toEqual([1, 2])
    expect(view['@accessibility']).toEqual({ label: 'Close' })
  })

  it('passes non-binding values (actions, nodes, primitives) through unchanged', () => {
    const action = () => {}
    // Class instances (like ComponentNode) are not plain objects: kept by identity.
    const node = new (class FakeNode {
      readonly kind = 'fake'
    })()
    const view = toViewProps({ action, child: node, n: 3 })
    expect(view.action).toBe(action)
    expect(view.child).toBe(node)
    expect(view.n).toBe(3)
    expect(isComponentNode(view.child)).toBe(false)
  })
})
