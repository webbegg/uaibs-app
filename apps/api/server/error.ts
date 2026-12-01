import { errorBody } from './error-body'

// The api's error handler (nitro.config.ts `errorHandler`): JSON from
// errorBody, which never echoes the api's internal URL or a fault's details.
// Server faults are logged here instead.
export default defineNitroErrorHandler((error, event) => {
  const body = errorBody(error)
  if (body.statusCode >= 500) console.error('[api]', getRequestURL(event).pathname, error.cause ?? error)
  setResponseStatus(event, body.statusCode, body.statusMessage)
  setResponseHeader(event, 'content-type', 'application/json')
  return send(event, JSON.stringify(body))
})
