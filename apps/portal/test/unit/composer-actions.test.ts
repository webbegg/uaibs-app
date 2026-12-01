import { describe, expect, it } from 'vitest'
import { ActionError, handleAction } from '../../server/composer/actions'
import { getPersona } from '../../server/mocks/personas'
import { buildPageData } from '../../server/a2ui/page-data'
import { quoteRates } from '../../server/tools'

const input = () => structuredClone(getPersona('family-de').input)
const action = (name: string, context: Record<string, unknown> = {}) => ({
  version: '1.0',
  action: { name, surfaceId: 'page', sourceComponentId: 'booking', timestamp: '2027-03-15T10:00:00Z', context }
})

const STAY = { checkIn: '2027-07-05', checkOut: '2027-07-08', adults: 2, children: [6] }

type Update = { version: string, updateDataModel: { surfaceId: string, path: string, value?: unknown } }

describe('handleAction', () => {
  it('searchAvailability updates the page data from the tools, with no model call', () => {
    const { messages, handled } = handleAction(input(), action('searchAvailability', { booking: STAY }))
    expect(handled).toBe(true)
    const updates = messages as Update[]
    expect(updates.every(m => m.version === '1.0' && m.updateDataModel.surfaceId === 'page')).toBe(true)
    const byPath = Object.fromEntries(updates.map(m => [m.updateDataModel.path, m.updateDataModel.value]))
    const expected = buildPageData({ hotelId: 'uai-mallorca-family', locale: 'de-DE', stay: STAY, signals: [] })
    expect(Object.keys(byPath)).toEqual(['/booking', '/rooms', '/offers', '/quote', '/choice', '/weather'])
    // A new search clears the rate picked for the old stay.
    expect(byPath['/choice']).toEqual({})
    expect(byPath['/booking']).toEqual(STAY)
    expect(byPath['/rooms']).toEqual(expected.rooms)
    expect(byPath['/quote']).toEqual(expected.quote)
  })

  it('names the action in the error, so an agent knows which call failed', () => {
    expect(() => handleAction(input(), action('searchAvailability', { booking: {} }))).toThrow(/^invalid searchAvailability: /)
    expect(() => handleAction(input(), action('selectRoom', {}))).toThrow(/^invalid selectRoom: /)
  })

  it('returns the agent output for a call from the visitor\'s agent, and rejects an unknown caller', () => {
    const { output } = handleAction(input(), { ...action('searchAvailability', { booking: STAY }), caller: 'webmcp' })
    expect(output).toMatchObject({ booking: STAY })
    expect(() => handleAction(input(), { ...action('searchAvailability', { booking: STAY }), caller: 'root' })).toThrow(ActionError)
  })

  it('selectRoom quotes that room for the stay', () => {
    const { messages } = handleAction(input(), action('selectRoom', { roomId: 'mallorca-family-suite', booking: STAY }))
    const [update] = messages as Update[]
    const flex = quoteRates({ hotelId: 'uai-mallorca-family', roomId: 'mallorca-family-suite', ...STAY }).filter(q => q.ratePlanId === 'flex')
    expect(update!.updateDataModel).toMatchObject({ path: '/quote', value: { roomId: 'mallorca-family-suite', totalCents: Math.min(...flex.map(q => q.totalCents)) } })
  })

  it('selectRoom quotes the rate the visitor chose', () => {
    const choice = { ratePlanId: 'non-refundable', board: 'HB' }
    const { messages } = handleAction(input(), action('selectRoom', { roomId: 'mallorca-family-suite', booking: STAY, choice }))
    const [update] = messages as Update[]
    const chosen = quoteRates({ hotelId: 'uai-mallorca-family', roomId: 'mallorca-family-suite', ...STAY })
      .find(q => q.ratePlanId === 'non-refundable' && q.board === 'HB')!
    expect(update!.updateDataModel).toMatchObject({
      path: '/quote',
      value: { roomId: 'mallorca-family-suite', ratePlanId: 'non-refundable', board: 'HB', totalCents: chosen.totalCents, freeCancellation: false }
    })
  })

  it('selectRoom with an empty choice quotes the cheapest flexible rate', () => {
    const { messages } = handleAction(input(), action('selectRoom', { roomId: 'mallorca-family-suite', booking: STAY, choice: {} }))
    expect((messages as Update[])[0]!.updateDataModel).toMatchObject({ value: { ratePlanId: 'flex' } })
  })

  it('rejects a rate the hotel does not sell', () => {
    for (const choice of [{ ratePlanId: 'flex', board: 'XX' }, { ratePlanId: 'secret', board: 'BB' }, { ratePlanId: 'flex' }]) {
      expect(() => handleAction(input(), action('selectRoom', { roomId: 'mallorca-family-suite', booking: STAY, choice })), JSON.stringify(choice)).toThrow(ActionError)
    }
  })

  it('rejects input the tools cannot serve', () => {
    const bad = [
      action('searchAvailability', { booking: { ...STAY, checkOut: STAY.checkIn } }),
      action('searchAvailability', { booking: { ...STAY, adults: 0 } }),
      action('searchAvailability', { booking: { ...STAY, children: [21] } }),
      action('searchAvailability', { booking: { checkIn: 'soon' } }),
      action('searchAvailability', {}),
      action('selectRoom', { roomId: 'madrid-executive', booking: STAY }),
      action('selectRoom', { roomId: 'mallorca-family-suite', booking: { ...STAY, checkIn: '', checkOut: '' } }),
      { version: '0.9', action: {} },
      'nonsense'
    ]
    for (const body of bad) expect(() => handleAction(input(), body), JSON.stringify(body)).toThrow(ActionError)
  })

  it('does not quote a room the search does not offer', () => {
    const coldStart = structuredClone(getPersona('cold-start').input)
    const feria = { checkIn: '2027-04-20', checkOut: '2027-04-25', adults: 2, children: [] }
    expect(() => handleAction(coldStart, action('selectRoom', { roomId: 'sevilla-junior-suite', booking: feria }))).toThrow(/not available/)
    expect(() => handleAction(coldStart, action('selectRoom', { roomId: 'sevilla-patio', booking: feria }))).not.toThrow()
  })

  it('leaves other events to the client', () => {
    expect(handleAction(input(), action('viewOffer', { offerId: 'x' }))).toEqual({ handled: false, messages: [] })
  })
})
