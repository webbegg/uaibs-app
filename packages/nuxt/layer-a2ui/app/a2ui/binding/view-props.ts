import { ResolvedBinding, isComponentNode, isWritable, type NodeProps } from '@a2ui/web_core'

// Turns a node's resolved props into view props:
// - a binding becomes its plain value, and a top-level binding also gets a
//   `set<Key>` setter (a no-op when the binding is read-only);
// - bindings nested in arrays and plain objects are unwrapped;
// - actions, child nodes and primitives pass through unchanged.

export type ViewProps = Record<string, unknown>

const noop = () => {}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object') return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function toViewValue(value: unknown): unknown {
  if (isComponentNode(value)) return value
  if (value instanceof ResolvedBinding) return toViewValue(value.value)
  if (Array.isArray(value)) return value.map(toViewValue)
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) out[k] = toViewValue(v)
    return out
  }
  return value
}

function setterName(key: string): string {
  return `set${key.charAt(0).toUpperCase()}${key.slice(1)}`
}

export function toViewProps(props: NodeProps): ViewProps {
  const result: ViewProps = {}
  for (const [key, inner] of Object.entries(props)) {
    result[key] = toViewValue(inner)
    if (inner instanceof ResolvedBinding) {
      result[setterName(key)] = isWritable(inner) ? inner.set : noop
    }
  }
  return result
}
