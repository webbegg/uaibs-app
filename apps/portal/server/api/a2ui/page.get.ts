import { standardPageFor } from '../../composer/compose'

// The standard page for this visitor (A2UI messages with the server's data),
// with no model call: what `/` server-renders before the composed page
// streams in, and what an opt-out shows.
export default defineEventHandler((event) => {
  setHeader(event, 'cache-control', 'private, no-store')
  return { messages: standardPageFor(profileForEvent(event)).messages }
})
