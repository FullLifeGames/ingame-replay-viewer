// What the specs of Black 2 in Showdown's battle room share (#247): the page around the frame
// (live-room-parent.ts) with Black 2's live page in it, and a game in EmulatorJS's place that draws
// two plain screens in the layout the page asks for, or the top one alone, and keeps what reaches
// it, from the keys, the mouse and the pads.
import { type BrowserContext, expect, type Page } from '@playwright/test'

import { BLACK2 } from '../src/web/addon/room-game.ts'
import type { Box } from '../src/web/addon/room-place.ts'
import { ROOM } from '../src/web/addon/testing.ts'
import { ROOM_QUERY } from '../src/web/live/room-port.ts'
import { droppedRow } from '../src/web/not-shown-list.ts'
import { notShownList } from '../src/web/not-shown-parts.ts'
import { header } from './gen5-fake-core.ts'
import { battleTo, GEN5 } from './live-gen5-tabs.ts'
import {
  chooseFile,
  hearIn,
  openFramed,
  placeIn,
  type RoomPage,
  startParent,
} from './live-room-parent.ts'

export type { RoomPage }

/** The page around the frame with Black 2's live page in it. */
export const startShowdownPage = () => startParent(`${GEN5}/?live=1&${ROOM_QUERY}`)

/** How the game in EmulatorJS's place behaves. */
export interface FakeGame {
  /** The browser holds the game's sound, so its frames stand still. */
  held?: boolean
  /** EmulatorJS gives up, and the browser has no WebGL. */
  fails?: boolean
  /** EmulatorJS still loads: it reports no start until the frame's `fake.start()`. */
  loads?: boolean
  /** The page's own cover lies over the game and silences it: this game never reaches the mark at
   * which the cover goes, so it stays (#260). */
  covered?: boolean
}

/** A cover that never comes, in place of the page's own. */
const NO_COVER = `
const none = () => {}
export const cover = () => ({ draw: async () => {}, blank: none, lift: none, resume: none, started: none })
`

/** The game in EmulatorJS's place, as its loader starts it. The canvas fills its box and shows the
 * picture whole in it, as the core does. */
const LOADER = `
const options = window.fakeGame
const box = document.querySelector('#game')
box.replaceChildren()
box.tabIndex = -1
const canvas = document.createElement('canvas')
canvas.style.cssText = 'display:block;width:100%;height:100%;object-fit:contain'
const draw = (layout) => {
  const side = layout === 'Left/Right'
  canvas.width = side ? 512 : 256
  canvas.height = side || layout === 'Top Only' ? 192 : 384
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
draw('Top/Bottom')
const fake = window.fake = { sets: [], inputs: [], frame: 0, resumed: 0, gain: { value: 0.5 } }
fake.asked = 0
// The core leaves full screen by itself a moment after its layout changed there.
const leaveFullScreen = () => {
  if (!document.fullscreenElement) return
  setTimeout(() => { fake.asked += 1; void document.exitFullscreen() }, 100)
}
fake.audio = {
  state: options.held ? 'suspended' : 'running',
  resume() { fake.resumed += 1; fake.audio.state = 'running'; return Promise.resolve() },
}
setInterval(() => { if (fake.audio.state === 'running') fake.frame += 1 }, 50)
const config = { noAutoFocus: window.EJS_noAutoFocus }
box.addEventListener('mousedown', () => { box.focus() })
box.addEventListener('keydown', ({ key }) => { fake.inputs.push(key) })
canvas.addEventListener('mousedown', () => { fake.inputs.push('tap') })
// The pads, read on a timer as EmulatorJS's handler does.
const gamepad = { getGamepads: () => [...(navigator.getGamepads?.() ?? [])] }
let down = false
setInterval(() => {
  const held = window.EJS_emulator.gamepad.getGamepads().some((pad) => pad?.buttons[0]?.pressed)
  if (held && !down) fake.inputs.push('pad')
  down = held
}, 10)
window.EJS_emulator = {
  pause() {}, on() {}, config, elements: { parent: box }, canvas, gamepad,
  failedToStart: options.fails === true,
  gameManager: {
    getFrameNum: () => fake.frame,
    simulateInput() {},
    setFastForwardRatio() {},
    toggleFastForward() {},
    toggleMainLoop() {},
    setVariable(option, value) {
      fake.sets.push([option, value])
      draw(value)
      if (option === 'melonds_screen_layout') leaveFullScreen()
    },
    Module: {
      HEAPU8: new Uint8Array(0),
      AL: { currentCtx: { sources: { 1: { gain: { gain: fake.gain } } }, audioCtx: fake.audio } },
    },
  },
}
fake.start = () => { box.append(canvas); window.EJS_onGameStart() }
if (!options.fails && !options.loads) fake.start()
// EmulatorJS's bar at a failed start: every button gone but Settings.
if (options.fails) {
  const menu = document.createElement('div')
  menu.className = 'ejs_menu_bar'
  const settings = document.createElement('button')
  settings.textContent = 'Settings'
  menu.append(settings)
  box.append(menu)
}
`

/** Runs in each document before its own scripts. */
function installFake(options: FakeGame): void {
  const scope = globalThis as unknown as {
    fakeGame: FakeGame
    document: {
      addEventListener(type: 'DOMContentLoaded', then: () => void): void
      querySelector(selector: string): { style: { visibility: string } } | null
    }
    HTMLCanvasElement: { prototype: { getContext: (this: unknown, type: string) => unknown } }
  }
  scope.fakeGame = options
  // The built page has no module to replace, so there the cover comes and only its look goes.
  if (options.covered !== true) {
    scope.document.addEventListener('DOMContentLoaded', () => {
      const cover = scope.document.querySelector('#cover')
      if (cover !== null) cover.style.visibility = 'hidden'
    })
  }
  if (options.fails !== true) return
  const { prototype } = scope.HTMLCanvasElement
  const own = prototype.getContext
  prototype.getContext = function (type: string) {
    return type.startsWith('webgl') ? null : own.call(this, type)
  }
}

/** A cover that never comes, on the dev server. The page's own goes at the game's `park` mark,
 * which the core's frames bring, and no core runs under a stand-in. */
export async function noCover(target: Page | BrowserContext): Promise<void> {
  await target.route(
    ({ pathname }) => pathname === '/cover.ts',
    (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: NO_COVER }),
  )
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
  if (options.covered !== true) await noCover(target)
  await target.addInitScript(installFake, options)
}

/** Opens the battle room at `origin`; the frame stands on the scene, as before the lead. */
export async function openRoom(
  page: Page,
  origin: string,
  options: FakeGame = {},
): Promise<RoomPage> {
  await drawGame(page, options)
  const url = `${origin}/battle-gen5ou-1`
  return openFramed(page, { url, frame: GEN5, screens: BLACK2.screens })
}

/** Puts the frame where the add-on does in a window of `height`, before the lead or after it. */
export const placeFrame = (page: Page, height: number, begun: boolean): Promise<Box> =>
  placeIn(page, BLACK2.screens, { height, begun })

/** Presses the prompt's button and picks a file with `bytes` in the chooser it opens. */
export const pickFile = (room: RoomPage, bytes = header()): Promise<void> =>
  chooseFile(room, 'game.nds', bytes)

/** The page's join arrived, then the add-on writes the battle's `messages`. */
export const hearBattle = (page: Page, messages: readonly string[]): Promise<void> =>
  hearIn(page, ROOM, messages)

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

/** What the game in EmulatorJS's place saw. */
export const fake = ({ game }: RoomPage) =>
  game.locator('#game').evaluate(() => {
    const { fake: seen } = globalThis as unknown as {
      fake: {
        sets: [string, string][]
        inputs: string[]
        frame: number
        resumed: number
        asked: number
        gain: { value: number }
      }
    }
    const { sets, inputs, frame, resumed, asked, gain } = seen
    return { sets, inputs, frame, resumed, asked, gain: gain.value }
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
