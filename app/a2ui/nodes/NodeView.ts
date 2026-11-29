import { computed, defineComponent, h, inject, type PropType, type VNodeChild } from 'vue'
import type { ComponentNode } from '@a2ui/web_core'
import { useSignal } from '../binding/use-signal'
import { toViewProps, type ViewProps } from '../binding/view-props'
import { isVueComponentImplementation, type A11yAttrs, type BuildChild } from '../catalog/types'
import { A2uiSurfaceKey } from '../surface/context'

function a11yOf(props: ViewProps): A11yAttrs {
  const a = props['@accessibility'] as Record<string, unknown> | undefined
  if (!a) return {}
  const attrs: A11yAttrs = {}
  if (typeof a.label === 'string') attrs['aria-label'] = a.label
  if (typeof a.description === 'string') attrs['aria-description'] = a.description
  if (typeof a.live === 'string') attrs['aria-live'] = a.live
  if (a.hidden === true) attrs['aria-hidden'] = true
  return attrs
}

/** Recursive dispatcher: renders one ComponentNode with its catalog implementation. */
export const NodeView = defineComponent({
  name: 'A2uiNodeView',
  props: {
    node: { type: Object as PropType<ComponentNode>, required: true },
    parentComponentType: { type: String, default: undefined }
  },
  setup(props) {
    const ctx = inject(A2uiSurfaceKey, undefined)
    const raw = useSignal(() => props.node.props)
    const view = computed(() => toViewProps(raw.value ?? {}))

    const buildChild: BuildChild = child =>
      h(NodeView, { key: child.instanceId, node: child, parentComponentType: props.node.type })

    const errorFallback = (type: string): VNodeChild =>
      ctx?.fallbacks?.error?.({
        componentId: props.node.componentId,
        parentComponentType: props.parentComponentType,
        error: { type, componentType: props.node.type }
      }) ?? null

    return () => {
      const node = props.node
      if (node.state === 'pending') {
        return ctx?.fallbacks?.pending?.({ componentId: node.componentId, parentComponentType: props.parentComponentType }) ?? null
      }
      if (node.state !== 'resolved') return errorFallback(node.state)
      if (!isVueComponentImplementation(node.impl)) return errorFallback('unsupported-implementation')
      // data-a2ui-* fall through to the implementation's root element: they
      // identify rendered nodes for tests, debugging and agent tooling.
      return h(node.impl.component, {
        'node': node,
        'props': view.value,
        'buildChild': buildChild,
        'a11y': a11yOf(view.value),
        'data-a2ui-id': node.componentId,
        'data-a2ui-type': node.type
      })
    }
  }
})
