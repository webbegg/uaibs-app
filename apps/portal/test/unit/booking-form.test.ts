import { describe, expect, it } from 'vitest'
import { datesInvalid, emptyBooking, withAdults, withChildAge, withChildCount, withRange } from '../../app/a2ui/catalog/hotel/booking-form'

const stay = { checkIn: '2027-08-02', checkOut: '2027-08-09', adults: 2, children: [5, 9] }

describe('booking form edits', () => {
  it('sets both dates from a range, or only the check-in while half picked', () => {
    expect(withRange(emptyBooking(), '2027-08-02', '2027-08-09')).toMatchObject({ checkIn: '2027-08-02', checkOut: '2027-08-09' })
    expect(withRange(stay, '2027-08-12')).toMatchObject({ checkIn: '2027-08-12', checkOut: '' })
    expect(withRange(stay)).toMatchObject({ checkIn: '', checkOut: '' })
  })

  it('never keeps a check-out on or before the check-in', () => {
    expect(withRange(stay, '2027-08-09', '2027-08-09').checkOut).toBe('')
    expect(withRange(stay, '2027-08-09', '2027-08-02').checkOut).toBe('')
  })

  it('keeps adults and children in range', () => {
    expect(withAdults(stay, 0).adults).toBe(1)
    expect(withAdults(stay, 99).adults).toBe(8)
    expect(withAdults(stay, 'x').adults).toBe(1)
    expect(withChildCount(stay, 4).children).toEqual([5, 9, 8, 8])
    expect(withChildCount(stay, 1).children).toEqual([5])
    expect(withChildCount(stay, 40).children).toHaveLength(6)
    expect(withChildAge(stay, 1, 30).children).toEqual([5, 17])
    expect(withChildAge(stay, 5, 3)).toBe(stay)
  })

  it('flags reversed dates', () => {
    expect(datesInvalid(stay)).toBe(false)
    expect(datesInvalid({ ...stay, checkOut: '2027-08-01' })).toBe(true)
    expect(datesInvalid(emptyBooking())).toBe(false)
  })

  it('does not change the booking it is given', () => {
    const before = structuredClone(stay)
    withChildCount(stay, 0)
    withRange(stay, '2027-09-01', '2027-09-03')
    expect(stay).toEqual(before)
  })
})
