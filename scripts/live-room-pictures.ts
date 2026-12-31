// A game's picture in the battle room's frame as pixels (#268): read from the game's canvas, and
// from a screenshot of Showdown's page, which shows what the player sees. A game draws what a ROM
// holds, so no picture leaves the run's folder (ADR 0002).
import type { Locator, Page } from '@playwright/test'

import type { Box, Size } from '../src/web/addon/room-place.ts'
import type { Pixels } from './live-room-blocks.ts'
import { pixelsOf } from './png-colours.ts'

/** The canvas's parts that the read touches; the scripts compile without the DOM types. */
interface Canvas {
  width: number
  height: number
  getContext(kind: '2d'): {
    drawImage(from: Canvas, x: number, y: number): void
    getImageData(x: number, y: number, width: number, height: number): { data: ArrayLike<number> }
  }
  toDataURL(): string
}
interface CanvasScope {
  document: { createElement(tag: 'canvas'): Canvas }
  requestAnimationFrame(look: () => void): void
}

/** The browser's frames that the read waits for a drawn one. */
const TRIES = 300

/** Runs in the frame: the canvas as a PNG. A WebGL canvas keeps what was drawn until the browser
 * shows it, so it is read after the core's own call in one of the browser's frames. */
const drawn = (element: unknown, tries: number): Promise<string> =>
  new Promise((resolve) => {
    const from = element as Canvas
    const scope = globalThis as unknown as CanvasScope
    let left = tries
    const look = () => {
      const copy = scope.document.createElement('canvas')
      copy.width = from.width
      copy.height = from.height
      const draw = copy.getContext('2d')
      draw.drawImage(from, 0, 0)
      const { data } = draw.getImageData(0, 0, copy.width, copy.height)
      let lit = false
      for (let at = 0; at < data.length && !lit; at += 4) lit = (data[at] ?? 0) > 0
      left -= 1
      if (lit || left === 0) resolve(copy.toDataURL())
      else scope.requestAnimationFrame(look)
    }
    scope.requestAnimationFrame(look)
  })

/** The pixels of the canvas that `canvas` names, and their PNG. */
export async function canvasPixels(canvas: Locator): Promise<{ pixels: Pixels; png: Buffer }> {
  const url = await canvas.evaluate(drawn, TRIES)
  const png = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')
  return { pixels: pixelsOf(png), png }
}

/** A screenshot of `page` in the screen's own pixels, `ratio` of them to each CSS pixel, and where
 * the box `shown` of the page lies in it. */
export async function shotPixels(
  page: Page,
  shown: Box,
  ratio: number,
): Promise<{ pixels: Pixels; region: Box }> {
  const pixels = pixelsOf(await page.screenshot({ scale: 'device' }))
  const region = {
    left: shown.left * ratio,
    top: shown.top * ratio,
    width: shown.width * ratio,
    height: shown.height * ratio,
  }
  return { pixels, region }
}

/** The box of the element that `element` names, in the page's own pixels. */
export async function boxOf(element: Locator): Promise<Box> {
  const box = await element.boundingBox()
  if (box === null) throw new Error('no picture to read')
  return { left: box.x, top: box.y, width: box.width, height: box.height }
}

export const sizeSaid = ({ width, height }: Size) => `${width.toFixed(1)} x ${height.toFixed(1)}`
