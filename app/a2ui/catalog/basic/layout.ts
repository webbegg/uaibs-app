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

export function justifyClass(value: unknown): string | undefined {
  return typeof value === 'string' ? JUSTIFY[value] : undefined
}

export function alignClass(value: unknown): string | undefined {
  return typeof value === 'string' ? ALIGN[value] : undefined
}

/** `weight` is a flex-grow factor inside Row/Column. */
export function weightStyle(weight: unknown): Record<string, number> | undefined {
  return typeof weight === 'number' ? { flexGrow: weight, flexBasis: 0 } : undefined
}
