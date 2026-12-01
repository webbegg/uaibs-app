import type { H3Error } from 'h3'

export interface ErrorBody {
  error: true
  statusCode: number
  statusMessage: string
  message: string
  data?: unknown
}

/**
 * The JSON an api error answers with. Behind the portal the api's own URL is
 * internal, so the body never echoes it (Nitro's default does, as `url`); a
 * server fault says only "Server Error". A caller error (4xx) keeps its
 * message and data, e.g. why an action was refused.
 */
export function errorBody(error: H3Error): ErrorBody {
  const statusCode = error.statusCode || 500
  if (error.unhandled || statusCode >= 500) {
    return { error: true, statusCode, statusMessage: 'Server Error', message: 'Server Error' }
  }
  const statusMessage = error.statusMessage || 'Error'
  return {
    error: true,
    statusCode,
    statusMessage,
    message: error.statusMessage || error.message,
    ...(error.data === undefined ? {} : { data: error.data })
  }
}
