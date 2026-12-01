import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { ActionError, createRegistry, defineAction } from './registry'

interface Ctx { caller: 'a2ui' | 'webmcp' }
const ctx = (caller: Ctx['caller'] = 'a2ui'): Ctx => ({ caller })

const echo = defineAction({
  name: 'echo',
  description: 'Echoes the text.',
  input: z.object({ text: z.string().max(5) }),
  readOnly: true,
  run: ({ text }, { caller }: Ctx) => ({ messages: [], output: { text, caller } })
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
