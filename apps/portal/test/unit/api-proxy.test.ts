import { describe, expect, it, vi } from 'vitest'

// The route relies on Nitro auto-imports; stand in the one it calls at load.
vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
const { forwardedHeaders, apiTarget } = await import('../../server/routes/api/[...path]')

describe('the portal\'s /api proxy', () => {
  it('tells the api the visitor\'s address, not the portal\'s, so each visitor keeps its own rate limit', () => {
    expect(forwardedHeaders({ socket: '203.0.113.7', trustProxy: false })).toEqual({ 'x-forwarded-for': '203.0.113.7' })
  })

  it('never passes on an address the visitor wrote themselves', () => {
    // Without a trusted proxy in front of the portal, X-Forwarded-For comes from the visitor.
    expect(forwardedHeaders({ forwardedFor: '6.6.6.6', socket: '203.0.113.7', trustProxy: false })).toEqual({ 'x-forwarded-for': '203.0.113.7' })
    // Behind one, only the entry it appended counts.
    expect(forwardedHeaders({ forwardedFor: '6.6.6.6, 198.51.100.4', socket: '10.0.0.2', trustProxy: true })).toEqual({ 'x-forwarded-for': '198.51.100.4' })
  })

  it('keeps every request on the api\'s /api, whatever the path says', () => {
    expect(apiTarget('http://api.internal:3001/', '/api/a2ui/page?persona=family-de')).toBe('http://api.internal:3001/api/a2ui/page?persona=family-de')
    expect(apiTarget('http://api.internal:3001', '/api/../../admin')).toBeUndefined()
    expect(apiTarget('http://api.internal:3001', '/api/%2e%2e/admin')).toBeUndefined()
    expect(apiTarget('http://api.internal:3001', '//evil.example/api/x')).toBeUndefined()
  })
})
