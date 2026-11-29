import type { ComponentNode, NodeAction } from '@a2ui/web_core'
import { runAction } from './run-action'

/**
 * Props and listeners that make a whole card act as a button when it has an
 * action: focusable, announced as a button, and activated by click, Enter or
 * Space. Without an action the card is plain content.
 */
export function clickable(action: NodeAction | undefined, node: ComponentNode) {
  if (!action) return {}
  return {
    role: 'button',
    tabindex: 0,
    class: 'cursor-pointer focus-visible:outline-2 focus-visible:outline-primary',
    onClick: () => runAction(action, node),
    onKeydown: (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return
      e.preventDefault()
      runAction(action, node)
    }
  }
}
