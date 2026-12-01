// Pure edits of the stay being searched (`/booking`), used by BookingWidget.
// ISO dates compare as strings; empty dates mean "search without dates".
import type { BookingView } from '@uai/storefront/page-data'

export const MAX_ADULTS = 8
export const MAX_CHILDREN = 6
const DEFAULT_CHILD_AGE = 8

export function emptyBooking(): BookingView {
  return { checkIn: '', checkOut: '', adults: 2, children: [] }
}

/** A range from the calendar; a half-picked range keeps only the check-in. */
export function withRange(b: BookingView, start?: string, end?: string): BookingView {
  const checkIn = start ?? ''
  const checkOut = end && checkIn && end > checkIn ? end : ''
  return { ...b, checkIn, checkOut }
}

export function withAdults(b: BookingView, adults: unknown): BookingView {
  return { ...b, adults: clamp(adults, 1, MAX_ADULTS, 1) }
}

export function withChildCount(b: BookingView, count: unknown): BookingView {
  const n = clamp(count, 0, MAX_CHILDREN, 0)
  const children = b.children.slice(0, n)
  while (children.length < n) children.push(DEFAULT_CHILD_AGE)
  return { ...b, children }
}

export function withChildAge(b: BookingView, index: number, age: unknown): BookingView {
  if (index < 0 || index >= b.children.length) return b
  const children = [...b.children]
  children[index] = clamp(age, 0, 17, DEFAULT_CHILD_AGE)
  return { ...b, children }
}

/** Both dates set and check-out not after check-in. */
export function datesInvalid(b: BookingView): boolean {
  return Boolean(b.checkIn && b.checkOut && b.checkOut <= b.checkIn)
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const n = Math.trunc(Number(value))
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}
