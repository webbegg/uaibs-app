// Layout helpers shared by the basic-catalog containers.

const JUSTIFY: Record<string, string> = {
  start: 'justify-start',
  center: 'justify-center',
  end: 'justify-end',
  spaceBetween: 'justify-between',
  spaceAround: 'justify-around',
  spaceEvenly: 'justify-evenly',
  stretch: 'justify-stretch'
}

const ALIGN: Record<string, string> = {
  start: 'items-start',
  center: 'items-center',
  end: 'items-end',
  stretch: 'items-stretch'
}

/** Own-key lookup: agent-supplied keys like `constructor` must not hit Object.prototype. */
export function lookup(table: Record<string, string>, key: unknown): string | undefined {
  return typeof key === 'string' && Object.hasOwn(table, key) ? table[key] : undefined
}

export function justifyClass(value: unknown): string | undefined {
  return lookup(JUSTIFY, value)
}

export function alignClass(value: unknown): string | undefined {
  return lookup(ALIGN, value)
}

/** `weight` is a flex-grow factor inside Row/Column. */
export function weightStyle(weight: unknown): Record<string, number> | undefined {
  return typeof weight === 'number' ? { flexGrow: weight, flexBasis: 0 } : undefined
}
