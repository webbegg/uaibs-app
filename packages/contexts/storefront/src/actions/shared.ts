// What the booking actions share: the stay schema, the A2UI update message,
// and the mapping of tool errors to the caller's error.
import { z } from 'zod'
import { ToolError } from '@uai/inventory'
import { PAGE_SURFACE_ID } from '../a2ui/fixtures'
import { RateNotSoldError } from '../a2ui/page-data'
import { ActionError } from './registry'

const stayDate = z.iso.date()
export const bookingSchema = z.object({
  checkIn: stayDate,
  checkOut: stayDate,
  adults: z.int().min(1).max(8),
  children: z.array(z.int().min(0).max(17)).max(6).describe('Ages of the children')
})

export const roomIdSchema = z.string().min(1).max(80)

export const update = (path: string, value: unknown) =>
  ({ version: '1.0', updateDataModel: { surfaceId: PAGE_SURFACE_ID, path, ...(value === undefined ? {} : { value }) } })

/** Runs a tool call, turning its input errors (and rates the hotel does not sell) into the caller's error. */
export function tool<T>(run: () => T): T {
  try {
    return run()
  } catch (err) {
    if (err instanceof ToolError || err instanceof RateNotSoldError) throw new ActionError(err.message)
    throw err
  }
}
