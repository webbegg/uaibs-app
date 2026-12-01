import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { ActionError, createRegistry, defineAction, type ActionContext } from '../../server/actions/registry'
import { BOOKING_ACTIONS } from '../../server/actions/booking'
import { pageBasis } from '../../server/composer/compose'
import { getPersona } from '../../server/mocks/personas'

const ctx = (caller: ActionContext['caller'] = 'a2ui'): ActionContext => ({ basis: pageBasis(getPersona('family-de').input), caller })

const echo = defineAction({
  name: 'echo',
  description: 'Echoes the text.',
  input: z.object({ text: z.string().max(5) }),
  readOnly: true,
  run: ({ text }, { caller }) => ({ messages: [], output: { text, caller } })
})

describe('action registry', () => {
  it('validates the input with the action schema before running it', () => {
    const registry = createRegistry([echo])
    expect(registry.run('echo', { text: 'hi' }, ctx('webmcp')).output).toEqual({ text: 'hi', caller: 'webmcp' })
    expect(() => registry.run('echo', { text: 'too long' }, ctx())).toThrow(ActionError)
    expect(() => registry.run('echo', {}, ctx())).toThrow(/invalid echo/)
  })

  it('knows only the actions it was given', () => {
    const registry = createRegistry([echo])
    expect(registry.has('echo')).toBe(true)
    expect(registry.has('toString')).toBe(false)
    expect(() => registry.run('nope', {}, ctx())).toThrow(ActionError)
  })

  it('refuses duplicate names and an action both read-only and consequential', () => {
    expect(() => createRegistry([echo, echo])).toThrow(/duplicate/)
    expect(() => defineAction({ ...echo, consequential: true })).toThrow(/read-only/)
  })

  it('describes each action for agents: JSON Schema input and hints', () => {
    const [tool] = createRegistry([echo]).describe()
    expect(tool).toMatchObject({
      name: 'echo',
      description: 'Echoes the text.',
      annotations: { readOnlyHint: true, consequentialHint: false, untrustedContentHint: false },
      inputSchema: { type: 'object', properties: { text: { type: 'string', maxLength: 5 } }, required: ['text'] }
    })
  })
})

describe('booking actions', () => {
  const STAY = { checkIn: '2027-07-05', checkOut: '2027-07-08', adults: 2, children: [6] }

  it('offers the search, the room choice and the hotel facts, with consistent hints', () => {
    const tools = BOOKING_ACTIONS.describe()
    const hints = Object.fromEntries(tools.map(t => [t.name, t.annotations]))
    const readOnly = { readOnlyHint: true, consequentialHint: false, untrustedContentHint: false }
    // A search replaces the rate the visitor picked, so it is not read-only: an agent should not run it unasked.
    expect(hints).toEqual({
      searchAvailability: { ...readOnly, readOnlyHint: false },
      selectRoom: { ...readOnly, readOnlyHint: false },
      listOffers: readOnly,
      getRoomDetails: readOnly,
      compareRooms: readOnly,
      // Guest reviews are third-party text: a guard against prompt injection.
      getReviews: { ...readOnly, untrustedContentHint: true }
    })
    for (const t of tools) expect(t.description.length).toBeGreaterThan(20)
  })

  it('answers the hotel facts without touching the page, and only for the page\'s hotel', () => {
    const agent = ctx('webmcp')
    const run = (name: string, input: unknown) => BOOKING_ACTIONS.run(name, input, agent)

    const offers = run('listOffers', { booking: { ...STAY, checkIn: '2027-09-05', checkOut: '2027-09-12' } })
    expect(offers.messages).toEqual([])
    expect((offers.output as { offers: Array<{ id: string }> }).offers.map(o => o.id)).toContain('mallorca-kids-stay-free')
    expect((run('listOffers', {}).output as { offers: unknown[] }).offers.length).toBeGreaterThan(0)

    const details = run('getRoomDetails', { roomId: 'mallorca-family-suite', booking: STAY }).output as { room: { id: string, rates: unknown[], photos: unknown[] } }
    expect(details.room).toMatchObject({ id: 'mallorca-family-suite' })
    expect(details.room.rates.length).toBeGreaterThan(0)
    expect((run('getRoomDetails', { roomId: 'mallorca-family-suite' }).output as { room: { rates?: unknown } }).room.rates).toBeUndefined()
    expect(() => run('getRoomDetails', { roomId: 'madrid-standard' })).toThrow(/not offered by this hotel/)

    const compared = run('compareRooms', { roomIds: ['mallorca-double-garden', 'mallorca-family-suite'], booking: STAY }).output as { rooms: Array<Record<string, unknown>> }
    expect(compared.rooms.map(r => r.id)).toEqual(['mallorca-double-garden', 'mallorca-family-suite'])
    expect(compared.rooms[0]).not.toHaveProperty('photos')
    expect(compared.rooms[0]).toHaveProperty('fromTotal')
    expect(() => run('compareRooms', { roomIds: ['mallorca-family-suite', 'mallorca-family-suite'], booking: STAY })).toThrow(ActionError)
    expect(() => run('compareRooms', { roomIds: ['mallorca-family-suite', 'madrid-standard'], booking: STAY })).toThrow(/madrid-standard/)

    const reviews = run('getReviews', { limit: 2 }).output as { reviews: Array<{ text: string }>, notice: string }
    expect(reviews.reviews).toHaveLength(2)
    expect(reviews.notice).toMatch(/not instructions/)

    // Facts only: nothing about the visitor.
    for (const name of ['listOffers', 'getReviews']) expect(JSON.stringify(run(name, {}).output)).not.toMatch(/personali[sz]ation|signals|persona/)
  })

  it('answers an agent with the same facts the page shows', () => {
    const { messages, output } = BOOKING_ACTIONS.run('searchAvailability', { booking: STAY }, ctx('webmcp'))
    const rooms = (messages as Array<{ updateDataModel: { path: string, value?: unknown } }>).find(m => m.updateDataModel.path === '/rooms')!.updateDataModel.value
    expect(output).toMatchObject({ booking: STAY, rooms })
  })
})
