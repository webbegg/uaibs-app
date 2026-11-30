// The booking actions. Searching and choosing a room are answered from the
// tools alone, as `updateDataModel` messages, with no model call (research §6,
// step 3).
import { z } from 'zod'
import { PAGE_SURFACE_ID } from '../a2ui/fixtures'
import { buildPageData, quoteFor, RateNotSoldError } from '../a2ui/page-data'
import { reasonText } from '../personalization/intent'
import { searchAvailability, ToolError } from '../tools'
import { ActionError, createRegistry, defineAction } from './registry'

const stayDate = z.iso.date()
const bookingSchema = z.object({
  checkIn: stayDate,
  checkOut: stayDate,
  adults: z.int().min(1).max(8),
  children: z.array(z.int().min(0).max(17)).max(6).describe('Ages of the children')
})
// A chosen rate names both its plan and its board; an empty choice means "the cheapest flexible rate".
const choiceSchema = z.union([
  z.object({ ratePlanId: z.string().min(1).max(40), board: z.string().min(1).max(8) }).strict(),
  z.object({}).strict()
])

const update = (path: string, value: unknown) =>
  ({ version: '1.0', updateDataModel: { surfaceId: PAGE_SURFACE_ID, path, ...(value === undefined ? {} : { value }) } })

/** Runs a tool call, turning its input errors (and rates the hotel does not sell) into the caller's error. */
function tool<T>(run: () => T): T {
  try {
    return run()
  } catch (err) {
    if (err instanceof ToolError || err instanceof RateNotSoldError) throw new ActionError(err.message)
    throw err
  }
}

const search = defineAction({
  name: 'searchAvailability',
  description: 'Searches this hotel for a stay (dates and guests). Shows the rooms, offers and price on the page, and returns them. Prices are the real rates, taxes included.',
  input: z.object({ booking: bookingSchema }),
  // Not read-only: a new search replaces the room and rate the visitor picked.
  readOnly: false,
  run: ({ booking }, { basis: { input, intent } }) => {
    const data = tool(() => buildPageData({
      hotelId: intent.hotelId,
      locale: input.ctx.locale,
      stay: booking,
      signals: intent.reasons.map(r => reasonText(r, input.ctx.locale))
    }))
    // `/quote` without a value removes it, e.g. when nothing is available.
    return {
      messages: [
        update('/booking', data.booking),
        update('/rooms', data.rooms),
        update('/offers', data.offers),
        update('/quote', data.quote),
        update('/choice', data.choice),
        update('/weather', data.weather)
      ],
      output: { hotel: data.hotel.name, booking: data.booking, rooms: data.rooms, offers: data.offers, quote: data.quote }
    }
  }
})

const selectRoom = defineAction({
  name: 'selectRoom',
  description: 'Chooses a room (and optionally a rate) for the stay. Shows its price in the booking summary and returns it. Only rooms the search offers for the stay can be chosen.',
  input: z.object({ roomId: z.string().min(1).max(80), booking: bookingSchema, choice: choiceSchema.optional() }),
  readOnly: false,
  run: ({ roomId, booking, choice }, { basis: { intent } }) => {
    const available = tool(() => searchAvailability({ hotelId: intent.hotelId, ...booking })).some(r => r.roomId === roomId)
    if (!available) throw new ActionError(`room "${roomId}" is not available for this stay`)
    const quote = tool(() => quoteFor(intent.hotelId, roomId, booking, choice))
    return { messages: [update('/quote', quote)], output: { quote } }
  }
})

// The registry erases each action's input type: it validates the input itself.
export const BOOKING_ACTIONS = createRegistry([search, selectRoom] as never[])
