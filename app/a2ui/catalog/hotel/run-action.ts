import type { ComponentNode, NodeAction } from '@a2ui/web_core'

/**
 * Runs a node action from a click handler. The call stays synchronous (user
 * activation is preserved); a failure is logged instead of becoming an
 * unhandled rejection.
 */
export function runAction(action: NodeAction | undefined, node: ComponentNode): void {
  if (!action) return
  const report = (err: unknown) => console.error(`[a2ui] action of "${node.componentId}" failed`, err)
  try {
    void Promise.resolve(action()).catch(report)
  } catch (err) {
    report(err)
  }
}
