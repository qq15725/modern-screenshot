import { Window } from 'happy-dom'
import { beforeAll, describe, expect, it } from 'vitest'

const baseUrl = 'https://example.com/app/page/123'

let hasCssUrl: typeof import('../src/css-url')['hasCssUrl']
let parseCssUrls: typeof import('../src/css-url')['parseCssUrls']

beforeAll(async () => {
  const window = new Window({ url: baseUrl })
  ;(globalThis as any).window = window
  const mod = await import('../src/css-url')
  hasCssUrl = mod.hasCssUrl
  parseCssUrls = mod.parseCssUrls
})

describe('parseCssUrls', () => {
  it('does not match url() nested inside a double-quoted SVG data URL', () => {
    const css = `--fx-noise: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'><filter id='a'><feTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='4' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23a)'/></svg>")`
    expect(parseCssUrls(css, baseUrl)).toEqual([])
  })

  it('does not match url() nested inside a single-quoted SVG data URL', () => {
    const css = `--fx-noise: url('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"><filter id="a"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="4" stitchTiles="stitch"/></filter><rect width="100%" height="100%" filter="url(%23a)"/></svg>')`
    expect(parseCssUrls(css, baseUrl)).toEqual([])
  })

  it('parses standard CSS urls', () => {
    expect(parseCssUrls('url(/a.png)', baseUrl)).toEqual([
      ['/a.png', 'https://example.com/a.png'],
    ])
    expect(parseCssUrls('url("/b.png")', baseUrl)).toEqual([
      ['/b.png', 'https://example.com/b.png'],
    ])
    expect(parseCssUrls(`url('/c.png')`, baseUrl)).toEqual([
      ['/c.png', 'https://example.com/c.png'],
    ])
    expect(parseCssUrls('url( "/d.png" )', baseUrl)).toEqual([
      ['/d.png', 'https://example.com/d.png'],
    ])
    expect(parseCssUrls('url(/a.png), url("/b.png")', baseUrl)).toEqual([
      ['/a.png', 'https://example.com/a.png'],
      ['/b.png', 'https://example.com/b.png'],
    ])
  })

  it('returns only the real url from a mixed declaration', () => {
    const css = `--fx-noise: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'><filter id='a'><feTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='4' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23a)'/></svg>"), url("/real.png")`
    expect(parseCssUrls(css, baseUrl)).toEqual([
      ['/real.png', 'https://example.com/real.png'],
    ])
  })
})

describe('hasCssUrl', () => {
  it('returns true for quoted, spaced and data url cases', () => {
    expect(hasCssUrl('url(/a.png)')).toBe(true)
    expect(hasCssUrl('url("/b.png")')).toBe(true)
    expect(hasCssUrl(`url('/c.png')`)).toBe(true)
    expect(hasCssUrl('url( "/d.png" )')).toBe(true)
    expect(hasCssUrl(`url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'><rect filter='url(%23a)'/></svg>")`)).toBe(true)
    expect(hasCssUrl(`url('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"><rect filter="url(%23a)"/></svg>')`)).toBe(true)
  })

  it('returns false when no url() is present', () => {
    expect(hasCssUrl('color: red')).toBe(false)
    expect(hasCssUrl('')).toBe(false)
  })
})
