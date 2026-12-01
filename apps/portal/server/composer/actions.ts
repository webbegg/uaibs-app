// A2UI actions sent by the page (POST /api/a2ui/action). Events in the
// booking action registry are answered by the server; the others are the
// client's to handle.
import { z } from 'zod'
import type { PersonalizationInput } from '../../shared/profile/schema'
import { PAGE_SURFACE_ID } from '../a2ui/fixtures'
import { BOOKING_ACTIONS } from '../actions/booking'
import { ActionError } from '../actions/registry'
import { pageBasis } from './compose'

export { ActionError }

const actionMessageSchema = z.object({
  version: z.literal('1.0'),
  // Our extension: who sent the action (a click, or the visitor's agent through WebMCP).
  caller: z.enum(['a2ui', 'webmcp']).default('a2ui'),
  action: z.object({
    name: z.string(),
    surfaceId: z.literal(PAGE_SURFACE_ID),
    sourceComponentId: z.string(),
    timestamp: z.string(),
    context: z.record(z.string(), z.unknown())
  })
})

export interface ActionResult {
  /** Whether the server answered the action; if not, the client handles it. */
  handled: boolean
  messages: unknown[]
  /** For the visitor's agent: what the action returns (facts only). */
  output?: unknown
}

export function handleAction(profile: PersonalizationInput, body: unknown): ActionResult {
  const message = actionMessageSchema.safeParse(body)
  if (!message.success) throw new ActionError(`invalid action message: ${z.prettifyError(message.error)}`)
  const { action, caller } = message.data
  if (!BOOKING_ACTIONS.has(action.name)) return { handled: false, messages: [] }
  // The same hotel and signals as the page the visitor sees, even for an unusable profile.
  const { messages, output } = BOOKING_ACTIONS.run(action.name, action.context, { basis: pageBasis(profile), caller })
  return { handled: true, messages, ...(caller === 'webmcp' ? { output } : {}) }
}
