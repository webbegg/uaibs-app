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

  it('offers the search and the room choice, with consistent hints', () => {
    const tools = BOOKING_ACTIONS.describe()
    expect(tools.map(t => t.name)).toEqual(['searchAvailability', 'selectRoom'])
    // Neither is read-only: a search replaces the rate the visitor picked, so an agent should not run it unasked.
    expect(tools.map(t => t.annotations)).toEqual(tools.map(() => ({ readOnlyHint: false, consequentialHint: false, untrustedContentHint: false })))
    for (const t of tools) expect(t.description.length).toBeGreaterThan(20)
  })

  it('answers an agent with the same facts the page shows', () => {
    const { messages, output } = BOOKING_ACTIONS.run('searchAvailability', { booking: STAY }, ctx('webmcp'))
    const rooms = (messages as Array<{ updateDataModel: { path: string, value?: unknown } }>).find(m => m.updateDataModel.path === '/rooms')!.updateDataModel.value
    expect(output).toMatchObject({ booking: STAY, rooms })
  })
})
