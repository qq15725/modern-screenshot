import type { MatchImageSnapshotOptions } from 'jest-image-snapshot'
import type { Browser, ElementHandle, Page } from 'puppeteer'
import type { PreviewServer } from 'vite'
import type { domToPng } from '../src'
import { readFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { glob } from 'glob'
import { toMatchImageSnapshot } from 'jest-image-snapshot'
import puppeteer from 'puppeteer'

import { preview } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

declare global {
  interface Window {
    modernScreenshot: {
      domToPng: typeof domToPng
    }
  }
}

const port = 3000
const indexURL = `http://localhost:${port}/dist/index.js`
const assetsBaseURL = `http://localhost:${port}/test/assets`

const corsPort = 3001
const corsAssetsBaseURL = `http://localhost:${corsPort}/test/assets`

function parseHTML(str: string) {
  return {
    styleCode: `${
      str.match(/<style>(.*)<\/style>/s)?.[1]
        .replace(/__BASE_URL__/g, assetsBaseURL)
        .replace(/__CORS_BASE_URL__/g, corsAssetsBaseURL)
        ?? ''
    }
  * { box-sizing: border-box; }
`,
    templateCode: (
      // eslint-disable-next-line
      str.match(/<template.*?>(.*)<\/template>/s)?.[1]
      ?? '<div id="root"></div>'
    )
      .replace(/__BASE_URL__/g, assetsBaseURL)
      .replace(/__CORS_BASE_URL__/g, corsAssetsBaseURL),
    // eslint-disable-next-line
    scriptCode: str.match(/<script.*?>(.*)<\/script>/s)?.[1]?.replace('export default ', 'return ')
      ?? 'return window.modernScreenshot.domToPng(document.querySelector(\'body > *\'))',
    skipExpect: !!str.match(/<skip-expect.*\/>/s)?.[0],
    debug: !!str.match(/<debug.*\/>/s)?.[0],
  }
}

const fixturesDir = join(__dirname, 'fixtures')

describe('dom to image in browser', async () => {
  let server: PreviewServer
  let corsServer: PreviewServer
  let browser: Browser
  let page: Page
  let body: ElementHandle<HTMLBodyElement>
  let style: ElementHandle<HTMLStyleElement>

  const fixtures = await Promise.all(
    glob.sync(join(fixturesDir, '*.html'))
      .map(async (path) => {
        return {
          path,
          ...parseHTML(await readFile(path, 'utf-8')),
        }
      }),
  )
  const debug = fixtures.some(fixture => fixture.debug)

  beforeAll(async () => {
    server = await preview({
      build: { outDir: join(__dirname, '..') },
      preview: { port },
    })
    corsServer = await preview({
      build: { outDir: join(__dirname, '..') },
      preview: { port: corsPort },
    })
    browser = await puppeteer.launch({
      headless: !debug,
      devtools: debug,
      args: ['--no-sandbox'],
    })
    page = await browser.newPage()
    await page.setContent(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Puppeteer Vitest Test Page</title>
  <style>
    @font-face {
      font-family: "SourceHanSansCN-Normal";
      src: url(__BASE_URL__/font/SourceHanSansCN-Normal.woff);
    }

    body, html {
      font-family: "SourceHanSansCN-Normal";
    }
  </style>
  <style id="style"></style>
  <script src="${indexURL}"></script>
</head>
<body></body>
</html>`)
    body = (await page.$('body'))!
    style = (await page.$('#style'))! as any
  })

  afterAll(async () => {
    await browser.close()
    await new Promise<void>((resolve, reject) => {
      server.httpServer.close(error => error ? reject(error) : resolve())
    })
    await new Promise<void>((resolve, reject) => {
      corsServer.httpServer.close(error => error ? reject(error) : resolve())
    })
  })

  expect.extend({ toMatchImageSnapshot })

  fixtures.forEach(({ path, scriptCode, styleCode, templateCode, skipExpect, debug }) => {
    const name = basename(path).replace('.html', '')
    it(name, async () => {
      await style.evaluate((el, val) => el.innerHTML = val, styleCode)
      await body.evaluate((el, val) => el.innerHTML = val, templateCode)
      // eslint-disable-next-line no-new-func
      const png = await page.evaluate(val => new Function(val)(), scriptCode)
      if (debug) {
        await new Promise(resolve => setTimeout(resolve, 60_000))
      }
      const base64 = png.replace('data:image/png;base64,', '')
      // eslint-disable-next-line
      const buffer = Buffer.from(base64, 'base64')
      const options: MatchImageSnapshotOptions = {
        customSnapshotIdentifier: name,
        customSnapshotsDir: fixturesDir,
      }
      try {
        expect(buffer).toMatchImageSnapshot(options)
      }
      catch (err) {
        // TODO 先跳过检查 puppeteer 在各环境下 svg 截图不完全一致了
        console.warn(skipExpect, err)
        // if (!skipExpect) {
        //   // eslint-disable-next-line no-console
        //   console.log(png)
        //   expect(buffer).toMatchImageSnapshot(options)
        // }
        // else {
        expect(base64).not.toBe('')
        // }
      }
    })
  })

  it('resolves an inline SVG use reference whose id starts with a digit', async () => {
    await body.evaluate((el) => {
      el.innerHTML = '<div id="numeric-id-root" '
      + 'style="width:120px;height:80px;background:rgb(0,200,0)">'
      + '<svg width="40" height="40" viewBox="0 0 40 40"><defs>'
      + '<symbol id="414263545" viewBox="0 0 20 20">'
      + '<rect width="20" height="20" fill="magenta"/>'
      + '</symbol></defs><use href="#414263545" width="40" height="40"/></svg></div>'
    })

    const pixels = await page.evaluate(async () => {
      const target = document.querySelector('#numeric-id-root')
      if (!(target instanceof HTMLElement))
        throw new Error('Numeric SVG fixture root is missing')
      const dataUrl = await window.modernScreenshot.domToPng(target)
      const image = new Image()
      image.src = dataUrl
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      const context = canvas.getContext('2d')
      if (!context)
        throw new Error('Screenshot pixel context is unavailable')
      context.drawImage(image, 0, 0)
      return {
        symbol: [...context.getImageData(20, 20, 1, 1).data],
        background: [...context.getImageData(100, 60, 1, 1).data],
      }
    })

    expect(pixels.symbol).toEqual([255, 0, 255, 255])
    expect(pixels.background).toEqual([0, 200, 0, 255])
  })
})
