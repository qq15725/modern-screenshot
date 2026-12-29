import type { Context } from './context'
import { contextFetch } from './fetch'
import { isDataUrl, resolveUrl } from './utils'

export async function replaceCssUrlToDataUrl(
  cssText: string,
  baseUrl: string | null,
  context: Context,
  isImage?: boolean,
): Promise<string> {
  if (!hasCssUrl(cssText))
    return cssText

  for (const [rawUrl, url] of parseCssUrls(cssText, baseUrl)) {
    try {
      const dataUrl = await contextFetch(
        context,
        {
          url,
          requestType: isImage ? 'image' : 'text',
          responseType: 'dataUrl',
        },
      )
      cssText = cssText.replace(toRE(rawUrl), `$1${dataUrl}$3`)
    }
    catch (error) {
      context.log.warn('Failed to fetch css data url', rawUrl, error)
    }
  }

  return cssText
}

export function hasCssUrl(cssText: string): boolean {
  return /url\(\s*(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^'"()\s]+)\s*\)/.test(cssText)
}

export const URL_RE = /url\(\s*(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|([^'"()\s]+))\s*\)/g

export function parseCssUrls(cssText: string, baseUrl: string | null): [string, string][] {
  const result: [string, string][] = []

  cssText.replace(URL_RE, (raw, doubleQuoted, singleQuoted, unquoted) => {
    const url = doubleQuoted ?? singleQuoted ?? unquoted
    if (url)
      result.push([url, resolveUrl(url, baseUrl)])
    return raw
  })

  return result.filter(([url]) => !isDataUrl(url))
}

function toRE(url: string): RegExp {
  // eslint-disable-next-line
  const escaped = url.replace(/([.*+?^${}()|\[\]\/\\])/g, '\\$1')
  return new RegExp(`(url\\(\\s*['"]?)(${escaped})(['"]?\\s*\\))`, 'g')
}
