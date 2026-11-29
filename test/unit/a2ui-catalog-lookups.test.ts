import { describe, expect, it } from 'vitest'
import { FALLBACK_ICON, iconFor } from '../../app/a2ui/catalog/basic/icons'
import { alignClass, justifyClass } from '../../app/a2ui/catalog/basic/layout'

// Names come from agent output: inherited Object members must not resolve.
const INHERITED = ['constructor', 'toString', '__proto__', 'hasOwnProperty']

describe('basic catalog lookups', () => {
  it('maps known icon names and falls back for unknown or inherited ones', () => {
    expect(iconFor('star')).toBe('i-lucide-star')
    expect(iconFor('nope')).toBe(FALLBACK_ICON)
    for (const name of INHERITED) expect(iconFor(name)).toBe(FALLBACK_ICON)
  })

  it('ignores inherited keys in justify/align', () => {
    expect(justifyClass('center')).toBe('justify-center')
    expect(alignClass('end')).toBe('items-end')
    for (const name of INHERITED) {
      expect(justifyClass(name)).toBeUndefined()
      expect(alignClass(name)).toBeUndefined()
    }
  })
})
