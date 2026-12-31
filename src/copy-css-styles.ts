import type { Context } from './context'
import { getDefaultStyle } from './get-default-style'
import { getDiffStyle } from './get-diff-style'
import { IN_CHROME } from './utils'

export function copyCssStyles<T extends HTMLElement | SVGElement>(
  node: T,
  cloned: T,
  isRoot: boolean,
  context: Context,
): Map<string, [string, string]> {
  const { ownerWindow, includeStyleProperties, currentParentNodeStyle } = context
  const clonedStyle = cloned.style
  const computedStyle = ownerWindow!.getComputedStyle(node)
  const defaultStyle = getDefaultStyle(node, null, context)
  currentParentNodeStyle?.forEach((_, key) => {
    defaultStyle.delete(key)
  })
  const style = getDiffStyle(computedStyle, defaultStyle, includeStyleProperties)

  // fix
  style.delete('transition-property')
  style.delete('all') // svg: all
  style.delete('d') // svg: d
  style.delete('content') // Safari shows pseudoelements if content is set
  if (isRoot) {
    style.delete('position') // blank image output if position is absolute or fixed
    style.set('margin-top', ['0', ''])
    style.set('margin-right', ['0', ''])
    style.set('margin-bottom', ['0', ''])
    style.set('margin-left', ['0', ''])
    style.set('margin-block-start', ['0', ''])
    style.set('margin-block-end', ['0', ''])
    style.set('margin-inline-start', ['0', ''])
    style.set('margin-inline-end', ['0', ''])
    style.set('box-sizing', ['border-box', ''])
  }
  // fix background-clip: text
  if (style.get('background-clip')?.[0] === 'text') {
    cloned.classList.add('______background-clip--text')
  }
  // fix chromium
  // https://github.com/RigoCorp/html-to-image/blob/master/src/cssFixes.ts
  if (IN_CHROME) {
    if (!style.has('font-kerning'))
      style.set('font-kerning', ['normal', ''])

    if (
      (
        style.get('overflow-x')?.[0] === 'hidden'
        || style.get('overflow-y')?.[0] === 'hidden'
      )
      && style.get('text-overflow')?.[0] === 'ellipsis'
      && node.scrollWidth === node.clientWidth
    ) {
      style.set('text-overflow', ['clip', ''])
    }
  }

  for (let len = clonedStyle.length, i = 0; i < len; i++) {
    clonedStyle.removeProperty(clonedStyle.item(i))
  }

  style.forEach(([value, priority], name) => {
    clonedStyle.setProperty(name, value, priority)
  })

  return style
}
