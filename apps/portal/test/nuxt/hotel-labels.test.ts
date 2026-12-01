import { describe, expect, it } from 'vitest'
import { amenity } from '../../app/a2ui/catalog/hotel/amenities'
import { boardLabel, createHotelMeta, MESSAGE_KEYS, nightsBetween } from '../../app/a2ui/catalog/hotel/meta'
import { ROOMS } from '../../server/mocks/network'

const LOCALES = ['en-GB', 'es-ES', 'de-DE', 'fr-FR']

describe('hotel labels', () => {
  it('has every label in every language', () => {
    for (const locale of LOCALES) {
      const { t } = createHotelMeta(locale)
      for (const key of MESSAGE_KEYS) expect(t(key, { n: 2, h: 48, time: '15:00', date: 'x', price: 'x', city: 'x', total: 3 }), `${locale} ${key}`).not.toMatch(/\{\w+\}|^$/)
    }
  })

  it('labels every amenity the mock rooms use, in every language', () => {
    for (const key of new Set(ROOMS.flatMap(r => r.amenities))) {
      for (const locale of LOCALES) expect(amenity(key, locale).icon, key).not.toBe('i-lucide-check')
    }
  })

  it('falls back for unknown amenities, prototype keys and languages', () => {
    expect(amenity('rooftop-bar', 'de-DE')).toEqual({ icon: 'i-lucide-check', label: 'Rooftop bar' })
    expect(amenity('constructor', 'en-GB')).toEqual({ icon: 'i-lucide-check', label: 'Constructor' })
    expect(amenity('wifi', 'it-IT').label).toBe('Free Wi-Fi')
  })

  it('labels boards, with a fallback for unknown codes', () => {
    const { t } = createHotelMeta('es-ES')
    expect(boardLabel(t, 'HB')).toBe('Media pensión')
    expect(boardLabel(t, 'XX')).toBe('XX')
    expect(boardLabel(t, 'constructor')).toBe('Constructor')
  })

  it('falls back to en-GB and EUR when /meta has an invalid locale or currency', () => {
    const meta = createHotelMeta('!!', 'not-a-currency')
    expect([meta.locale, meta.currency]).toEqual(['en-GB', 'EUR'])
    expect(meta.money(12000)).toBe('€120')
    expect(createHotelMeta('de-DE', '??').money(12000)).toMatch(/120\s€/)
  })

  it('counts nights between ISO dates', () => {
    expect(nightsBetween('2027-03-28', '2027-03-29')).toBe(1)
    expect(nightsBetween('2027-08-02', '2027-08-09')).toBe(7)
    expect(nightsBetween('', '2027-08-09')).toBe(0)
    expect(nightsBetween('2027-08-09', '2027-08-02')).toBe(0)
  })
})
