// What the specs of our live page in Showdown's battle room share (#247): a page of another origin
// that stands for Showdown's, with a scene, a chat field and the frame, and a game in EmulatorJS's
// place that draws two plain screens in the layout the page asks for. The page around the frame
// speaks the add-on's part over the port by hand; the add-on's own part comes with its specs.
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

import { type BrowserContext, expect, type FrameLocator, type Page } from '@playwright/test'

import type { BattleValue } from '../src/live/relay.ts'
import { RELAY_KEYS, RELAY_VERSION } from '../src/live/relay.ts'
import { BLACK2 } from '../src/web/addon/room-game.ts'
import { type Box, placeRoom } from '../src/web/addon/room-place.ts'
import { ROOM } from '../src/web/addon/testing.ts'
import { handPort, ROOM_BAR, ROOM_QUERY, type TO_PAGE } from '../src/web/live/room-port.ts'
import { droppedRow } from '../src/web/not-shown-list.ts'
import { notShownList } from '../src/web/not-shown-parts.ts'
import { header } from './gen5-fake-core.ts'
import { battleTo, GEN5 } from './live-gen5-tabs.ts'

/** A name that both browsers resolve to this machine and that is no secure context over http. */
export const PLAIN_HOST = 'showdown.test'

/** Showdown's old client at a window 1600 px wide: its scene and its left column. */
export const SCENE: Box = { left: 0, top: 56, width: 640, height: 360 }
export const WIDTH = 1600

/** The message that carries the port, as `handPort` posts it. */
function portWord(): unknown {
  let word: unknown
  const frame = {
    postMessage: (message: unknown) => {
      word = message
    },
  }
  handPort(frame, GEN5, undefined)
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

const SHOWDOWN = `<!doctype html><meta charset="utf-8"><title>Showdown's stand-in</title>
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
  frame.src = ${JSON.stringify(`${GEN5}/?live=1&${ROOM_QUERY}`)}
  frame.onload = () => {
    room.loads += 1
    const { port1, port2 } = new MessageChannel()
    room.port = port1
    port1.onmessage = ({ data }) => {
      if (data.content) for (const [key, value] of data.content) take(key, value)
      else if (data.key) take(data.key, data.value)
      else if (data.room) room.words.push(data.room)
    }
    frame.contentWindow.postMessage(${JSON.stringify(portWord())}, ${JSON.stringify(GEN5)}, [port2])
  }
  document.body.append(frame)
</script>`

/** Serves the page around the frame on loopback; no isolation headers, as Showdown sends none. */
export async function startShowdownPage() {
  const server = createServer((_, response) => {
    response.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' })
    response.end(SHOWDOWN)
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

/** How the game in EmulatorJS's place behaves. */
export interface FakeGame {
  /** The browser holds the game's sound, so its frames stand still. */
  held?: boolean
  /** EmulatorJS gives up, and the browser has no WebGL. */
  fails?: boolean
  /** EmulatorJS still loads: it reports no start until the frame's `fake.start()`. */
  loads?: boolean
}

/** The game in EmulatorJS's place, as its loader starts it. The canvas fills its box and shows the
 * picture whole in it, as the core does. */
const LOADER = `
const options = window.fakeGame
const box = document.querySelector('#game')
box.replaceChildren()
box.tabIndex = -1
const canvas = document.createElement('canvas')
canvas.style.cssText = 'display:block;width:100%;height:100%;object-fit:contain'
const draw = (side) => {
  canvas.width = side ? 512 : 256
  canvas.height = side ? 192 : 384
  const pen = canvas.getContext('2d')
  for (const [at, color, name] of [[0, '#345a8a', 'top screen'], [1, '#8a3434', 'touch screen']]) {
    const [x, y] = side ? [at * 256, 0] : [0, at * 192]
    pen.fillStyle = '#ffd34d'
    pen.fillRect(x, y, 256, 192)
    pen.fillStyle = color
    pen.fillRect(x + 4, y + 4, 248, 184)
    pen.fillStyle = 'white'
    pen.font = '20px sans-serif'
    pen.fillText(name, x + 70, y + 100)
  }
}
draw(false)
const fake = window.fake = { sets: [], frame: 0, resumed: 0, gain: { value: 0.5 } }
fake.audio = {
  state: options.held ? 'suspended' : 'running',
  resume() { fake.resumed += 1; fake.audio.state = 'running'; return Promise.resolve() },
}
setInterval(() => { if (fake.audio.state === 'running') fake.frame += 1 }, 50)
const config = { noAutoFocus: window.EJS_noAutoFocus }
box.addEventListener('mousedown', () => { box.focus() })
window.EJS_emulator = {
  pause() {}, on() {}, config, elements: { parent: box }, canvas,
  failedToStart: options.fails === true,
  gameManager: {
    getFrameNum: () => fake.frame,
    setVariable(option, value) { fake.sets.push([option, value]); draw(value === 'Left/Right') },
    Module: {
      HEAPU8: new Uint8Array(0),
      AL: { currentCtx: { sources: { 1: { gain: { gain: fake.gain } } }, audioCtx: fake.audio } },
    },
  },
}
fake.start = () => { box.append(canvas); window.EJS_onGameStart() }
if (!options.fails && !options.loads) fake.start()
`

/** Runs in each document before its own scripts. */
function installFake(options: FakeGame): void {
  const scope = globalThis as unknown as {
    fakeGame: FakeGame
    HTMLCanvasElement: { prototype: { getContext: (this: unknown, type: string) => unknown } }
  }
  scope.fakeGame = options
  if (options.fails !== true) return
  const { prototype } = scope.HTMLCanvasElement
  const own = prototype.getContext
  prototype.getContext = function (type: string) {
    return type.startsWith('webgl') ? null : own.call(this, type)
  }
}

/** Puts the drawn game in EmulatorJS's place for every document that `target` opens. */
export async function drawGame(target: Page | BrowserContext, options: FakeGame = {}) {
  await target.route('**/emulatorjs/data/loader.js', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/javascript',
      body: LOADER,
    }),
  )
  await target.addInitScript(installFake, options)
}

export interface RoomPage {
  readonly page: Page
  /** Our live page inside the frame. */
  readonly game: FrameLocator
  /** Page errors, and requests off the two origins. */
  readonly faults: string[]
}

/** Opens the battle room at `origin`; the frame stands on the scene, as before the lead. */
export async function openRoom(
  page: Page,
  origin: string,
  options: FakeGame = {},
): Promise<RoomPage> {
  const faults: string[] = []
  page.on('pageerror', (error) => faults.push(error.message))
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.protocol.startsWith('http') && ![origin, GEN5].includes(url.origin)) {
      faults.push(request.url())
    }
  })
  await drawGame(page, options)
  await page.setViewportSize({ width: WIDTH, height: 900 })
  await page.goto(`${origin}/battle-gen5ou-1`)
  await placeFrame(page, 900, false)
  const game = page.frameLocator('iframe')
  await expect(game.locator('#room-back')).toBeEnabled({ timeout: 60_000 })
  return { page, game, faults }
}

/** Puts the frame where the add-on does in a window of `height`, before the lead or after it. */
export async function placeFrame(page: Page, height: number, begun: boolean): Promise<Box> {
  await page.setViewportSize({ width: WIDTH, height })
  const placed = placeRoom({
    scene: SCENE,
    room: { ...SCENE, height: height - SCENE.top },
    window: { width: WIDTH, height },
    bar: ROOM_BAR,
    begun,
    screens: BLACK2.screens,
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

/** Presses the prompt's button and picks a file with `bytes` in the chooser it opens. */
export async function pickFile({ page, game }: RoomPage, bytes = header()): Promise<void> {
  const chooser = page.waitForEvent('filechooser')
  await game.locator('#room-file').click()
  await (
    await chooser
  ).setFiles({ name: 'game.nds', mimeType: 'application/octet-stream', buffer: bytes })
}

/** The store's values at the add-on's end. */
export const values = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as RoomScope).room.values)

export const words = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as RoomScope).room.words)

export const loads = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as RoomScope).room.loads)

/** Says `word` to the page in the frame, as the add-on does. */
export const say = (page: Page, word: (typeof TO_PAGE)[number]) =>
  page.evaluate((room) => {
    ;(globalThis as unknown as RoomScope).room.port.postMessage({ room })
  }, word)

/** The game started in the room: the file is picked and the battle stands at turn 1. */
export async function startGame(opened: RoomPage): Promise<void> {
  await pickFile(opened)
  await hearBattle(opened.page, battleTo(1).messages)
  await expect(opened.game.locator('#game canvas')).toBeVisible({ timeout: 30_000 })
}

/** Writes the list of what the game does not show into the page, as its live play does: one row for
 * each of `lines`, the battle log's lines. No game runs here that would bring one. */
export async function writeList({ page }: RoomPage, lines: readonly string[]): Promise<void> {
  const rows = lines.map((text, line) => droppedRow({ line, reason: 'chat', text }))
  const list = JSON.stringify(notShownList(rows))
  const frame = page.frames().find((each) => each.url().startsWith(GEN5))
  if (frame === undefined) throw new Error('no frame holds our page')
  await frame.evaluate(`import('/not-shown-view.ts').then((view) => view.growNotShown(${list}))`)
}

/** The page's join arrived, then the add-on writes the battle's `messages`. */
export async function hearBattle(page: Page, messages: readonly string[]): Promise<void> {
  await expect.poll(async () => RELAY_KEYS.wanted in (await values(page))).toBe(true)
  const value: BattleValue = { version: RELAY_VERSION, room: ROOM, messages, state: 'playing' }
  await page.evaluate(
    ([key, battle]) => {
      ;(globalThis as unknown as RoomScope).room.port.postMessage({ key, value: battle })
    },
    [RELAY_KEYS.battle, value] as const,
  )
}

/** What the game in EmulatorJS's place saw. */
export const fake = ({ game }: RoomPage) =>
  game.locator('#game').evaluate(() => {
    const { fake: seen } = globalThis as unknown as {
      fake: { sets: [string, string][]; resumed: number; gain: { value: number } }
    }
    return { sets: seen.sets, resumed: seen.resumed, gain: seen.gain.value }
  })

/** The pixels of `selector` that lie outside its own height. */
export const cutOff = ({ game }: RoomPage, selector: string) =>
  game.locator(selector).evaluate((element) => {
    const { scrollHeight, clientHeight } = element as unknown as {
      scrollHeight: number
      clientHeight: number
    }
    return scrollHeight - clientHeight
  })

/** The parts of the DOM that `rowsOf` reads; the e2e compiles without its types. */
interface TextScope {
  document: {
    createRange(): { selectNodeContents(node: unknown): void; getClientRects(): Iterable<Rect> }
    createElement(tag: 'canvas'): { getContext(type: '2d'): Pen }
  }
  getComputedStyle(element: unknown): { font: string }
}
interface Rect {
  readonly top: number
  readonly bottom: number
}
interface Pen {
  font: string
  measureText(
    text: string,
  ): Record<`${'font' | 'actual'}BoundingBox${'Ascent' | 'Descent'}`, number>
}

/** What the player sees of the line in `selector`: its rows, and how far its letters reach over the
 * edge of the bar's lines, where they would be cut. The glyphs' own box may stand over its row. */
export const rowsOf = ({ game }: RoomPage, selector: string) =>
  game.locator(selector).evaluate((element) => {
    const scope = globalThis as unknown as TextScope
    const { document } = scope
    const line = element as unknown as {
      textContent: string
      closest(selector: string): { getBoundingClientRect(): Rect }
    }
    const range = document.createRange()
    range.selectNodeContents(line)
    const rows = [...range.getClientRects()]
    const pen = document.createElement('canvas').getContext('2d')
    pen.font = scope.getComputedStyle(line).font
    const ink = pen.measureText(line.textContent)
    const edge = line.closest('#room-lines').getBoundingClientRect()
    const bar = line.closest('#room-bar').getBoundingClientRect()
    const baseline = (row: Rect | undefined) => (row?.top ?? 0) + ink.fontBoundingBoxAscent
    return {
      rows: new Set(rows.map(({ top }) => Math.round(top))).size,
      above: edge.top - (baseline(rows[0]) - ink.actualBoundingBoxAscent),
      below: baseline(rows.at(-1)) + ink.actualBoundingBoxDescent - edge.bottom,
      inBar: edge.top >= bar.top && edge.bottom <= bar.bottom,
    }
  })
