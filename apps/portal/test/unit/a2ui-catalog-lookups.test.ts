import { describe, expect, it } from 'vitest'
import { FALLBACK_ICON, iconFor, MAX_SVG_PATH, svgPathOf } from '../../app/a2ui/catalog/basic/icons'
import { alignClass, justifyClass } from '../../app/a2ui/catalog/basic/layout'

// Names come from agent output: inherited Object members must not resolve.
const INHERITED = ['constructor', 'toString', '__proto__', 'hasOwnProperty']

describe('basic catalog lookups', () => {
  it('maps known icon names and falls back for unknown or inherited ones', () => {
    expect(iconFor('star')).toBe('i-lucide-star')
    expect(iconFor('nope')).toBe(FALLBACK_ICON)
    for (const name of INHERITED) expect(iconFor(name)).toBe(FALLBACK_ICON)
  })

  it('takes a custom icon path only when it is plain, bounded path data', () => {
    expect(svgPathOf({ svgPath: 'M12 2 L22 22 H2 Z' })).toBe('M12 2 L22 22 H2 Z')
    expect(svgPathOf({ svgPath: 'M1.5e-1,2 a1 1 0 0 1 -2 3z' })).toBe('M1.5e-1,2 a1 1 0 0 1 -2 3z')
    expect(svgPathOf({ svgPath: 'M0 0 '.repeat(MAX_SVG_PATH) })).toBeUndefined()
    expect(svgPathOf({ svgPath: 'M0 0" onload="x' })).toBeUndefined()
    expect(svgPathOf({ svgPath: 42 })).toBeUndefined()
    expect(svgPathOf('star')).toBeUndefined()
    expect(svgPathOf(null)).toBeUndefined()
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
