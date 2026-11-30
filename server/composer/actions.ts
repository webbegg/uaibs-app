// A2UI actions sent by the page (POST /api/a2ui/action). Searching and
// choosing a room are answered from the tools alone, as `updateDataModel`
// messages, with no model call (research §6, step 3). Other events are the
// client's to handle for now.
import { z } from 'zod'
import type { PersonalizationInput } from '../../shared/profile/schema'
import { PAGE_SURFACE_ID } from '../a2ui/fixtures'
import { buildPageData, quoteFor, RateNotSoldError } from '../a2ui/page-data'
import { reasonText } from '../personalization/intent'
import { pageBasis } from './compose'
import { searchAvailability, ToolError } from '../tools'

export class ActionError extends Error {
  readonly statusCode = 400
}

const actionMessageSchema = z.object({
  version: z.literal('1.0'),
  action: z.object({
    name: z.string(),
    surfaceId: z.literal(PAGE_SURFACE_ID),
    sourceComponentId: z.string(),
    timestamp: z.string(),
    context: z.record(z.string(), z.unknown())
  })
})

const stayDate = z.iso.date()
const bookingSchema = z.object({
  checkIn: stayDate,
  checkOut: stayDate,
  adults: z.int().min(1).max(8),
  children: z.array(z.int().min(0).max(17)).max(6)
})

const searchContext = z.object({ booking: bookingSchema })
// A chosen rate names both its plan and its board; an empty choice means "the cheapest flexible rate".
const choiceSchema = z.union([
  z.object({ ratePlanId: z.string().min(1).max(40), board: z.string().min(1).max(8) }).strict(),
  z.object({}).strict()
])
const selectRoomContext = z.object({ roomId: z.string().min(1).max(80), booking: bookingSchema, choice: choiceSchema.optional() })

export interface ActionResult {
  /** Whether the server answered the action; if not, the client handles it. */
  handled: boolean
  messages: unknown[]
}

const update = (path: string, value: unknown) =>
  ({ version: '1.0', updateDataModel: { surfaceId: PAGE_SURFACE_ID, path, ...(value === undefined ? {} : { value }) } })

function parse<T>(schema: z.ZodType<T>, value: unknown, what: string): T {
  const result = schema.safeParse(value)
  if (!result.success) throw new ActionError(`invalid ${what}: ${z.prettifyError(result.error)}`)
  return result.data
}

/** Runs a tool call, turning its input errors into a 400. */
function tool<T>(run: () => T): T {
  try {
    return run()
  } catch (err) {
    if (err instanceof ToolError) throw new ActionError(err.message)
    throw err
  }
}

/** A rate the hotel does not sell is the visitor's input error, not a server error. */
function quoteOrReject<T>(run: () => T): T {
  try {
    return tool(run)
  } catch (err) {
    if (err instanceof RateNotSoldError) throw new ActionError(err.message)
    throw err
  }
}

export function handleAction(profile: PersonalizationInput, body: unknown): ActionResult {
  const { action } = parse(actionMessageSchema, body, 'action message')
  // The same hotel and signals as the page the visitor sees, even for an unusable profile.
  const { input, intent } = pageBasis(profile)

  switch (action.name) {
    case 'searchAvailability': {
      const { booking } = parse(searchContext, action.context, 'search')
      const data = tool(() => buildPageData({
        hotelId: intent.hotelId,
        locale: input.ctx.locale,
        stay: booking,
        signals: intent.reasons.map(r => reasonText(r, input.ctx.locale))
      }))
      // `/quote` without a value removes it, e.g. when nothing is available.
      return {
        handled: true,
        messages: [
          update('/booking', data.booking),
          update('/rooms', data.rooms),
          update('/offers', data.offers),
          update('/quote', data.quote),
          update('/choice', data.choice),
          update('/weather', data.weather)
        ]
      }
    }
    case 'selectRoom': {
      const { roomId, booking, choice } = parse(selectRoomContext, action.context, 'room selection')
      // Only rooms the search offers for this stay get a price.
      const available = tool(() => searchAvailability({ hotelId: intent.hotelId, ...booking })).some(r => r.roomId === roomId)
      if (!available) throw new ActionError(`room "${roomId}" is not available for this stay`)
      return { handled: true, messages: [update('/quote', quoteOrReject(() => quoteFor(intent.hotelId, roomId, booking, choice)))] }
    }
    default:
      return { handled: false, messages: [] }
  }
}
