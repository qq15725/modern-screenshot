import { Window } from 'happy-dom'
import { describe, expect, it } from 'vitest'
import { domToForeignObjectSvg } from '../src'

const MARGIN_PROPERTIES = [
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left',
  'margin-block-start',
  'margin-block-end',
  'margin-inline-start',
  'margin-inline-end',
] as const

const ROOT_MARGIN_PROPERTIES = MARGIN_PROPERTIES

function createDocument(html: string) {
  const window = new Window()
  const document = window.document
  document.write(`<html><body>${html}</body></html>`)
  return { window, document }
}

function getRootElement(document: ReturnType<typeof createDocument>['document']): HTMLElement {
  const el = document.querySelector('#t')
  expect(el).not.toBeNull()
  // happy-dom's Element does not overlap the lib DOM HTMLElement type
  return el as unknown as HTMLElement
}

function getClonedElement(svg: SVGElement, selector: string): HTMLElement {
  const el = svg.querySelector<HTMLElement>(selector)
  expect(el).not.toBeNull()
  return el!
}

function expectMargin(el: HTMLElement, name: string, value: string) {
  const actual = el.style.getPropertyValue(name)?.replace(/px$/, '')?.trim()
  expect(actual).toBe(value)
}

describe('root element margins', () => {
  it('are zeroed for a root <p> even when the page sets margin: 0', async () => {
    const { document } = createDocument('<style>p { margin: 0; }</style><p id="t">Hello</p>')
    const p = getRootElement(document)
    const svg = await domToForeignObjectSvg(p)
    const cloned = getClonedElement(svg, 'p')
    for (const name of ROOT_MARGIN_PROPERTIES) {
      expectMargin(cloned, name, '0')
    }
  })

  it('are zeroed for a root <p> even when the page sets margin: 20px', async () => {
    const { document } = createDocument('<style>p { margin: 20px; }</style><p id="t">Hello</p>')
    const p = getRootElement(document)
    const svg = await domToForeignObjectSvg(p)
    const cloned = getClonedElement(svg, 'p')
    for (const name of ROOT_MARGIN_PROPERTIES) {
      expectMargin(cloned, name, '0')
    }
  })

  it('still allow an explicit options.style margin to win', async () => {
    const { document } = createDocument('<style>p { margin: 0; }</style><p id="t">Hello</p>')
    const p = getRootElement(document)
    const svg = await domToForeignObjectSvg(p, { style: { marginTop: '10px' } })
    const cloned = getClonedElement(svg, 'p')
    expectMargin(cloned, 'margin-top', '10')
    for (const name of ROOT_MARGIN_PROPERTIES) {
      if (name !== 'margin-top') {
        expectMargin(cloned, name, '0')
      }
    }
  })

  it('keep margins of non-root nodes', async () => {
    const { document } = createDocument('<style>p { margin: 20px; }</style><p>Hello</p>')
    const svg = await domToForeignObjectSvg(document.body as unknown as HTMLElement)
    const cloned = getClonedElement(svg, 'p')
    for (const name of ['margin-top', 'margin-right', 'margin-bottom', 'margin-left']) {
      expectMargin(cloned, name, '20')
    }
  })
})
