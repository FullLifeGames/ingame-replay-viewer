// The page of another origin that stands for Showdown's in the specs of the battle room (#247,
// #248): a scene, a move button, a chat field and the frame with one of our live pages. It speaks the
// add-on's part over the port by hand, and it hands the frame's page the battle as the add-on writes
// it. Each game brings the frame's address and its battle's room (live-room-page.ts,
// live-room-emerald-page.ts); the add-on's own part comes with its specs.
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

import { expect, type FrameLocator, type Page } from '@playwright/test'

import type { BattleValue } from '../src/live/relay.ts'
import { RELAY_KEYS, RELAY_VERSION } from '../src/live/relay.ts'
import { type Box, placeRoom, type Screens } from '../src/web/addon/room-place.ts'
import { reachOf } from '../src/web/addon/room-stand.ts'
import { handPort, ROOM_BAR, type TO_PAGE } from '../src/web/live/room-port.ts'

/** A name that both browsers resolve to this machine and that is no secure context over http. */
export const PLAIN_HOST = 'showdown.test'

/** Showdown's old client at a window 1600 px wide: its scene and its left column. */
export const SCENE: Box = { left: 0, top: 56, width: 640, height: 360 }
export const WIDTH = 1600

/** The message that carries the port, as `handPort` posts it. */
function portWord(address: string): unknown {
  let word: unknown
  const frame = {
    postMessage: (message: unknown) => {
      word = message
    },
  }
  handPort(frame, address, undefined)
  return word
}

/** What the page around the frame holds: the store's other end, and the page's words. */
interface RoomScope {
  room: {
    values: Record<string, unknown>
    words: string[]
    loads: number
    port: { postMessage(message: unknown): void }
  }
}

const showdownHtml = (
  address: string,
) => `<!doctype html><meta charset="utf-8"><title>Showdown's stand-in</title>
<style>
  body { margin: 0; background: #dfe6ee; font: 14px sans-serif }
  #scene { position: absolute; left: 0; top: 56px; width: 640px; height: 360px; background: #9db }
  #moves { position: absolute; left: 0; top: 416px; width: 640px }
  #chat { position: absolute; left: 700px; top: 80px }
  iframe { position: fixed; border: 0 }
</style>
<div id="scene">Showdown's scene</div><div id="moves"><button>Showdown's own move</button></div>
<input id="chat" aria-label="Chat">
<script>
  const room = globalThis.room = { values: {}, words: [], loads: 0 }
  const take = (key, value) => {
    if (value === undefined) delete room.values[key]
    else room.values[key] = value
  }
  const frame = document.createElement('iframe')
  frame.allow = 'autoplay; fullscreen; gamepad; screen-wake-lock'
  frame.src = ${JSON.stringify(address)}
  frame.onload = () => {
    room.loads += 1
    const { port1, port2 } = new MessageChannel()
    room.port = port1
    port1.onmessage = ({ data }) => {
      if (data.content) for (const [key, value] of data.content) take(key, value)
      else if (data.key) take(data.key, data.value)
      else if (data.room) room.words.push(data.room)
    }
    frame.contentWindow.postMessage(${JSON.stringify(portWord(address))}, ${JSON.stringify(new URL(address).origin)}, [port2])
  }
  document.body.append(frame)
</script>`

/** Serves the page with the frame at `address` on loopback; no isolation headers, as Showdown sends
 * none. */
export async function startParent(address: string) {
  const html = showdownHtml(address)
  const server = createServer((_, response) => {
    response.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' })
    response.end(html)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = String((server.address() as AddressInfo).port)
  return {
    origin: `http://127.0.0.1:${port}`,
    plain: `http://${PLAIN_HOST}:${port}`,
    close: () => {
      server.close()
      server.closeAllConnections()
    },
  }
}

export interface RoomPage {
  readonly page: Page
  /** Our live page inside the frame. */
  readonly game: FrameLocator
  /** Page errors, and requests off the two origins. */
  readonly faults: string[]
}

interface Framed {
  /** The address of the battle room's page around the frame. */
  readonly url: string
  /** The origin of the frame's page. */
  readonly frame: string
  readonly screens: Screens
}

/** Opens the battle room at `url`; the frame stands on the scene, as before the lead. */
export async function openFramed(page: Page, { url, frame, screens }: Framed): Promise<RoomPage> {
  const faults: string[] = []
  const allowed = [new URL(url).origin, frame]
  page.on('pageerror', (error) => faults.push(error.message))
  page.on('request', (request) => {
    const asked = new URL(request.url())
    if (asked.protocol.startsWith('http') && !allowed.includes(asked.origin)) {
      faults.push(request.url())
    }
  })
  await page.setViewportSize({ width: WIDTH, height: 900 })
  await page.goto(url)
  await placeIn(page, screens, { height: 900, begun: false })
  const game = page.frameLocator('iframe')
  await expect(game.locator('#room-back')).toBeEnabled({ timeout: 60_000 })
  return { page, game, faults }
}

/** Puts the frame where the add-on does for a game of `screens`, in a window of `height`, before the
 * lead or after it. */
export async function placeIn(
  page: Page,
  screens: Screens,
  { height, begun }: { height: number; begun: boolean },
): Promise<Box> {
  await page.setViewportSize({ width: WIDTH, height })
  const placed = placeRoom({
    scene: SCENE,
    room: { ...SCENE, height: height - SCENE.top },
    window: { width: WIDTH, height },
    bar: ROOM_BAR,
    begun,
    screens,
    under: reachOf(screens, { scene: SCENE }),
  })
  if (placed === undefined) throw new Error('the frame hides')
  await page.locator('iframe').evaluate((frame, { left, top, width, height: high }) => {
    Object.assign((frame as unknown as { style: object }).style, {
      left: `${String(left)}px`,
      top: `${String(top)}px`,
      width: `${String(width)}px`,
      height: `${String(high)}px`,
    })
  }, placed.frame)
  return placed.frame
}

/** Presses the prompt's button and picks a file of `bytes` in the chooser it opens. */
export async function chooseFile(
  { page, game }: RoomPage,
  name: string,
  buffer: Buffer,
): Promise<void> {
  const chooser = page.waitForEvent('filechooser')
  await game.locator('#room-file').click()
  await (await chooser).setFiles({ name, mimeType: 'application/octet-stream', buffer })
}

/** The store's values at the add-on's end. */
export const values = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as RoomScope).room.values)

export const words = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as RoomScope).room.words)

/** A word on whether the frame may be cleared. */
const onFrame = (word: string): boolean => word === 'waiting' || word === 'show'

/** A word on the frame's size, which the page says once it has the port (#268). */
const onSize = (word: string): boolean => word === 'larger' || word === 'smaller'

/** The player's presses that reached the page of Showdown. */
export const pressed = async (page: Page) =>
  (await words(page)).filter((word) => !onFrame(word) && !onSize(word))

/** The latest word on the frame: `show` brings a cleared frame back. */
export const frameWord = async (page: Page) => (await words(page)).filter(onFrame).at(-1)

export const loads = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as RoomScope).room.loads)

/** Says `word` to the page in the frame, as the add-on does. */
export const say = (page: Page, word: (typeof TO_PAGE)[number]) =>
  page.evaluate((room) => {
    ;(globalThis as unknown as RoomScope).room.port.postMessage({ room })
  }, word)

/** The page's join arrived, then the add-on writes the `messages` of the battle in `room`. */
export async function hearIn(page: Page, room: string, messages: readonly string[]) {
  await expect.poll(async () => RELAY_KEYS.wanted in (await values(page))).toBe(true)
  const value: BattleValue = { version: RELAY_VERSION, room, messages, state: 'playing' }
  await page.evaluate(
    ([key, battle]) => {
      ;(globalThis as unknown as RoomScope).room.port.postMessage({ key, value: battle })
    },
    [RELAY_KEYS.battle, value] as const,
  )
}
