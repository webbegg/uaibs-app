import { BOOKING_ACTIONS } from '../../actions/booking'

// The booking actions the visitor's browser agent may call (WebMCP): name,
// description, JSON Schema input and hints. The same for every visitor.
export default defineEventHandler((event) => {
  setHeader(event, 'Cache-Control', 'public, max-age=300')
  return BOOKING_ACTIONS.describe()
})
