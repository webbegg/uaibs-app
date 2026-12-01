import type { Component, VNode } from 'vue'
import type { ComponentApi, ComponentNode } from '@a2ui/web_core'

/** Renders a child node in the parent's slot. */
export type BuildChild = (child: ComponentNode) => VNode

/** aria-* attributes derived from the component's `@accessibility`. */
export type A11yAttrs = Partial<Record<'aria-label' | 'aria-description' | 'aria-live', string> & Record<'aria-hidden', boolean>>

/** Props every A2UI component implementation receives. */
export interface A2uiComponentProps<P = Record<string, unknown>> {
  /** The node being rendered (id, type, dataPath, metadata). */
  node: ComponentNode
  /** Resolved props: bindings unwrapped to values, `set<Key>` setters for bound props. */
  props: P
  /** Renders a child node (from `child` / `children` props). */
  buildChild: BuildChild
  /** Spread on the focusable element. */
  a11y: A11yAttrs
}

/** A catalog component API paired with the Vue component that renders it. */
export interface VueComponentImplementation extends ComponentApi {
  readonly component: Component
}

export function isVueComponentImplementation(impl: unknown): impl is VueComponentImplementation {
  return !!impl && typeof impl === 'object' && 'component' in impl && !!(impl as { component?: unknown }).component
}

/** Bundles a component API (name + schema) with its Vue implementation. */
export function createVueComponent<Api extends ComponentApi>(api: Api, component: Component): Api & VueComponentImplementation {
  return { ...api, component }
}
