import { describe, expect, it } from 'vitest'
import { mediaUrl } from '../../app/a2ui/catalog/basic/media'

// Image and Video URLs come from agent output or its data model.
describe('media URLs from an agent', () => {
  it.each([
    'https://images.pexels.com/photos/1/pool.jpeg',
    'https://example.test/a.mp4?w=200&h=300',
    '/images/hero.jpg'
  ])('keeps %s', (url) => {
    expect(mediaUrl(url)).toBe(url)
  })

  it.each([
    // Browsers strip tab and newlines, turning these into //evil.test.
    '/\t/evil.test/x.png',
    '/\n/evil.test/x.png',
    '/\r\\evil.test/x.png',
    '\u0000https://x.test/a.png',
    ' https://x.test/a.png',
    // Mixed content and credentials.
    'http://example.test/a.mp4',
    'https://user:pass@x.test/a.png',
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'data:image/svg+xml,<svg onload=alert(1)>',
    '//evil.test/x.png',
    '/\\evil.test/x.png',
    'blob:https://x/1',
    'images/relative.jpg',
    '',
    `https://x.test/${'a'.repeat(4096)}`
  ])('drops %s', (url) => {
    expect(mediaUrl(url)).toBeUndefined()
  })

  it('drops anything that is not a string', () => {
    expect([mediaUrl(undefined), mediaUrl(42), mediaUrl({ url: 'https://x.test' })]).toEqual([undefined, undefined, undefined])
  })
})
