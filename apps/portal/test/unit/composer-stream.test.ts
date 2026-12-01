import { describe, expect, it, vi } from 'vitest'
import { streamPage } from '../../server/composer/stream'
import { composePage, type ComposeResult } from '../../server/composer/compose'
import { getPersona } from '../../server/mocks/personas'

function recorder() {
  const events: Array<[string, unknown]> = []
  return { events, send: async (name: string, data: unknown) => void events.push([name, data]) }
}

const quietLog = () => ({ warn: vi.fn(), error: vi.fn() })

describe('streamPage', () => {
  it('sends status, the page, then done', async () => {
    const { events, send } = recorder()
    await streamPage(send, () => composePage({ input: structuredClone(getPersona('cold-start').input) }), quietLog())
    expect(events.map(e => e[0])).toEqual(['status', 'a2ui', 'done'])
    expect(events[1]![1]).toMatchObject({ source: 'fallback' })
  })

  it('sends an error event, then done, when no page can be built', async () => {
    const { events, send } = recorder()
    const log = quietLog()
    await streamPage(send, async () => {
      throw new Error('unknown hotel')
    }, log)
    expect(events.map(e => e[0])).toEqual(['status', 'error', 'done'])
    expect(JSON.stringify(events[1]![1])).not.toContain('unknown hotel')
    expect(log.error).toHaveBeenCalled()
  })

  it('logs rejected answers even when the retry fixed them', async () => {
    const { send } = recorder()
    const log = quietLog()
    const result = { ...(await composePage({ input: structuredClone(getPersona('cold-start').input) })), source: 'model', fallbackReason: undefined, attempts: [{ problems: ['numbers or prices'] }, { problems: [] }] } as ComposeResult
    await streamPage(send, async () => result, log)
    expect(log.warn).toHaveBeenCalledWith('[composer] model answers rejected', expect.objectContaining({ problems: [['numbers or prices']] }))
  })
})
