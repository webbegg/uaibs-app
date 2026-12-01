// The portal's booking actions on the shared registry (`@uai/actions`): every
// action here runs with the page the visitor sees as its context.
import { createRegistry as createGenericRegistry, defineAction as defineGenericAction, type Action } from '@uai/actions'
import type { PageBasis } from '../composer/compose'

export { ActionError } from '@uai/actions'
export type { ActionDescription, ActionRegistry, ActionResult } from '@uai/actions'

export interface ActionContext {
  /** The hotel, stay and signals of the page the visitor sees. */
  basis: PageBasis
  /** Who asked: a click on the page, or the visitor's agent. */
  caller: 'a2ui' | 'webmcp'
}

export type BookingAction<I = unknown> = Action<I, ActionContext>

export const defineAction = <I>(action: BookingAction<I>): BookingAction<I> => defineGenericAction(action)

export const createRegistry = (actions: BookingAction[]) => createGenericRegistry<ActionContext>(actions)
