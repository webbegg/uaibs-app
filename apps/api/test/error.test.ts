import { describe, expect, it } from 'vitest'
import { createError } from 'h3'
import { errorBody } from '../server/error-body'

describe('api error body', () => {
  it('keeps a caller error\'s status, message and data', () => {
    const body = errorBody(createError({ statusCode: 400, statusMessage: 'Bad action', data: { message: 'invalid selectRoom' } }))
    expect(body).toEqual({ error: true, statusCode: 400, statusMessage: 'Bad action', message: 'Bad action', data: { message: 'invalid selectRoom' } })
  })

  it('never names the api\'s own address: behind the portal it is internal', () => {
    const body = errorBody(createError({ statusCode: 404, statusMessage: 'Not found' }))
    expect(JSON.stringify(body)).not.toMatch(/url|127\.0\.0\.1|localhost|:3001/)
  })

  it('tells nothing about a server fault', () => {
    const fault = createError(new Error('Cannot find package \'zod3\' imported from /srv/apps/api/.output/server/chunks/x.mjs'))
    expect(errorBody(fault)).toEqual({ error: true, statusCode: 500, statusMessage: 'Server Error', message: 'Server Error' })
  })
})
