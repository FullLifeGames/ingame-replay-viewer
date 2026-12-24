// What the spec of the battle room in Showdown's own client shares (#247): live play's servers with
// the built Gen 5 page, a player at Team Preview with the add-on as the page server hands it out,
// and what the player sees of the button, the frame and the scene. A drawn picture stands for the
// game (live-room-page.ts).
import type { Server } from 'node:http'
import { join } from 'node:path'

import { type Browser, expect, type FrameLocator } from '@playwright/test'
import { build } from 'vite'

import { startBuiltServer, writeUnpackerScript } from '../scripts/gen5-built.ts'
import { type BattlePreview, clientFlow, clientTab } from '../scripts/gen5-live-practice-client.ts'
import { showdownSetup } from '../scripts/gen5-live-practice-driver.ts'
import { GEN5_PATHS } from '../scripts/gen5-paths.ts'
import { buildLivePages, type Live, LIVE_FOLDERS, startLive } from '../scripts/live-serve.ts'
import { packedTeams } from '../scripts/live-teams.ts'
import type { Box } from '../src/web/addon/room-place.ts'
import { ROOM_QUERY } from '../src/web/live/room-port.ts'
import { drawGame, type FakeGame, type RoomPage } from './live-room-page.ts'
import { type CLIENT_OBJECT, openTabs, type Tabs } from './live-tabs.ts'

export const PORTS = { page: 5186, standIn: 5187, showdown: 5191, client: 5192, friend: 5193 }
export const PAGE = `http://127.0.0.1:${String(PORTS.page)}`
/** The address the add-on gives the frame. */
export const FRAME_PAGE = `${PAGE}/live/?${ROOM_QUERY}`

export type Client = keyof typeof CLIENT_OBJECT

export interface RoomStack {
  readonly live: Live
  readonly pages: Server
  /** The add-on as the page server hands it out. */
  readonly script: string
}

/** Builds the pages and starts Showdown, its own client and the page server. */
export async function startRoomStack(): Promise<RoomStack> {
  const built = join(LIVE_FOLDERS.e2e, '..', 'live-e2e-gen5')
  await build({
    configFile: false,
    root: GEN5_PATHS.page,
    cacheDir: `${built}-vite-cache`,
    logLevel: 'warn',
    build: { outDir: built, emptyOutDir: true },
  })
  await writeUnpackerScript(built)
  await buildLivePages(LIVE_FOLDERS.e2e)
  const folders = { folder: LIVE_FOLDERS.e2e, gen5Folder: built }
  const live = await startLive({ host: false, ports: PORTS, seed: 5, ...folders })
  const options = { host: false, port: PORTS.page }
  const pages = await startBuiltServer(options, { ...GEN5_PATHS, built }, live.routes)
  const script = await (await fetch(`${PAGE}/live/addon.user.js`)).text()
  return { live, pages, script }
}

export async function stopRoomStack({ live, pages }: RoomStack): Promise<void> {
  pages.closeAllConnections()
  await new Promise((resolve) => pages.close(resolve))
  await live.stop()
}

/** The names of both clients that the spec calls, as `evaluate` sees them. */
interface ClientScope {
  app: {
    rooms: Record<string, object>
    moveRoomBy(room: object | undefined, by: number): void
    leaveRoom(id: string): void
    addPopupMessage(text: string): void
    closePopup(): void
  }
  PS: {
    rooms: Record<string, object>
    prefs: { set(name: string, value: string | null): void }
    moveRoom(room: object | undefined, to: 'left' | 'right', background: boolean): void
    leave(id: string): void
    alert(text: string): void
    closePopup(): void
    update(): void
  }
  BattleSound: { muted: boolean }
  irvKeys: string[]
}

/** What the player sees now: the rectangles by the page, and what lies under the frame's middle. */
interface Seen {
  readonly scene: Box | undefined
  readonly room: Box | undefined
  readonly frame: Box | undefined
  readonly focus: 'game' | 'room' | 'elsewhere'
  /** The line around the frame shows. */
  readonly line: boolean
  readonly muted: boolean
}

/** The parts of the DOM that `seenIn` reads; the e2e compiles without its types. */
interface SeenElement {
  readonly className: string
  getBoundingClientRect(): Box
  getClientRects(): { readonly length: number }
  querySelector(selector: string): SeenElement | null
  contains(other: unknown): boolean
}
interface SeenScope {
  document: {
    activeElement: SeenElement | null
    querySelector(selector: string): SeenElement | null
  }
  getComputedStyle(element: unknown): { visibility: string }
}

/** Runs in Showdown's page. */
function seenIn(room: string): Seen {
  const scope = globalThis as unknown as SeenScope & ClientScope
  const { document } = scope
  const boxOf = (element: SeenElement | null | undefined): Box | undefined => {
    if (!element || element.getClientRects().length === 0) return undefined
    const { left, top, width, height } = element.getBoundingClientRect()
    return { left, top, width, height }
  }
  const element = document.querySelector(`#room-${room}`)
  const frame = document.querySelector('#irv-room')
  const shows = frame !== null && scope.getComputedStyle(frame).visibility === 'visible'
  const active = document.activeElement
  const game = active !== null && active === document.querySelector('#irv-room iframe')
  return {
    scene: boxOf(element?.querySelector('.battle')),
    room: boxOf(element),
    frame: shows ? boxOf(frame) : undefined,
    focus: game ? 'game' : element?.contains(active) === true ? 'room' : 'elsewhere',
    line: frame?.className === 'irv-keys',
    muted: scope.BattleSound.muted,
  }
}

/** Runs in Showdown's page and in the frame: keeps the keys that arrive. */
function countKeys(): void {
  const scope = globalThis as unknown as ClientScope & {
    addEventListener(type: string, listener: (event: { key: string }) => void, all: true): void
  }
  scope.irvKeys = []
  scope.addEventListener(
    'keydown',
    ({ key }) => {
      scope.irvKeys.push(key)
    },
    true,
  )
}

/** A player with the add-on in Showdown's own client, in a battle at Team Preview. */
export interface RoomPlayer extends BattlePreview {
  readonly client: Client
  readonly tabs: Tabs
  readonly game: FrameLocator
  /** The frame with the player's page, as the helpers of live-room-page.ts take it. */
  readonly inFrame: RoomPage
  /** How often the frame loaded our page. */
  loads(): number
}

export async function atPreview(
  browser: Browser,
  { script }: RoomStack,
  client: Client,
  drawn: FakeGame = {},
): Promise<RoomPlayer> {
  const { origin, origins, sockets } = showdownSetup(client, PAGE)
  // The header says `@noframes`: the add-on never runs in our page's frame.
  const topOnly = `if (window === window.top) {\n${script}\n}`
  const tabs = await openTabs(browser, topOnly, origins, { sockets })
  await drawGame(tabs.context, drawn)
  let loads = 0
  tabs.context.on('request', (request) => {
    if (request.isNavigationRequest() && request.url() === FRAME_PAGE) loads += 1
  })
  const [team] = packedTeams()
  if (team === undefined) throw new Error('no sample team')
  const found = await clientTab(client, origin, team).preview(tabs, '')
  const { s } = found
  await s.setViewportSize({ width: 1600, height: 900 })
  const game = s.frameLocator('#irv-room iframe')
  const inFrame = { page: s, game, faults: [] }
  return { ...found, client, tabs, game, inFrame, loads: () => loads }
}

export const button = ({ s }: RoomPlayer) => s.locator('#irv-play')

export const seen = ({ s, room }: RoomPlayer): Promise<Seen> => s.evaluate(seenIn, room)

/** The frame stands on the scene: on it alone before the lead, else down to the room's foot. */
export async function onScene(player: RoomPlayer, begun: boolean, message: string): Promise<void> {
  await expect
    .poll(
      async () => {
        const { scene, room, frame } = await seen(player)
        if (scene === undefined || room === undefined || frame === undefined) return 'out of sight'
        const window = player.s.viewportSize() ?? { width: 0, height: 0 }
        const sceneFoot = scene.top + scene.height
        const foot = begun ? Math.max(sceneFoot, room.top + room.height) : sceneFoot
        const wanted = [
          scene.left,
          scene.top,
          Math.min(scene.width, window.width - scene.left),
          Math.min(foot, window.height) - scene.top,
        ]
        const got = [frame.left, frame.top, frame.width, frame.height]
        const off = got.map((value, at) => Math.abs(value - (wanted[at] ?? 0)))
        return Math.max(...off) <= 1 ? 'on the scene' : `${got.join(' ')}, not ${wanted.join(' ')}`
      },
      { message },
    )
    .toBe('on the scene')
}

/** Counts the keys in Showdown's page and in the frame from now on. */
export async function watchKeys({ s, game }: RoomPlayer) {
  await s.evaluate(countKeys)
  await game.locator('html').evaluate(countKeys)
  const read = () => (globalThis as unknown as ClientScope).irvKeys.splice(0)
  return async () => ({
    showdown: await s.evaluate(read),
    game: await game.locator('html').evaluate(read),
  })
}

type Act = 'right' | 'left' | 'close' | 'popup' | 'unpop'

/** Runs in the old client's page. */
function actInOld([room, act]: readonly [string, Act]): void {
  const { app } = globalThis as unknown as ClientScope
  const acts: Record<Act, () => void> = {
    right: () => {
      app.moveRoomBy(app.rooms[room], 1)
    },
    left: () => {
      app.moveRoomBy(app.rooms[room], -1)
    },
    close: () => {
      app.leaveRoom(room)
    },
    popup: () => {
      app.addPopupMessage('A message of Showdown')
    },
    unpop: () => {
      app.closePopup()
    },
  }
  acts[act]()
}

/** Runs in the new client's page. */
function actInNew([room, act]: readonly [string, Act]): void {
  const { PS } = globalThis as unknown as ClientScope
  const acts: Record<Act, () => void> = {
    right: () => {
      PS.moveRoom(PS.rooms[room], 'right', false)
    },
    left: () => {
      PS.moveRoom(PS.rooms[room], 'left', false)
    },
    close: () => {
      PS.leave(room)
    },
    popup: () => {
      PS.alert('A message of Showdown')
    },
    unpop: () => {
      PS.closePopup()
    },
  }
  acts[act]()
  PS.update()
}

/** Calls the client's own object, as its menus do. */
const act = ({ s, client, room }: RoomPlayer, what: Act) =>
  s.evaluate(client === 'old' ? actInOld : actInNew, [room, what] as const)

export const toPanel = (player: RoomPlayer, side: 'left' | 'right') => act(player, side)
export const closeRoom = (player: RoomPlayer) => act(player, 'close')
export const openPopup = (player: RoomPlayer) => act(player, 'popup')
export const closePopup = (player: RoomPlayer) => act(player, 'unpop')

/** The new client's own choice of the battle room's layout; none gives the choice back to it. */
export const setLayout = ({ s }: RoomPlayer, layout: string | null) =>
  s.evaluate((name) => {
    const { PS } = globalThis as unknown as ClientScope
    PS.prefs.set('battlelayout', name)
    PS.update()
  }, layout)

/** Whether a popup of Showdown takes a click at the frame's middle. */
export const popupAbove = ({ s }: RoomPlayer) =>
  s.evaluate(() => {
    const { document } = globalThis as unknown as {
      document: {
        querySelector(selector: string): SeenElement
        elementFromPoint(x: number, y: number): { closest(selector: string): unknown } | null
      }
    }
    const { left, top, width, height } = document.querySelector('#irv-room').getBoundingClientRect()
    const under = document.elementFromPoint(left + width / 2, top + height / 2)
    return under !== null && under.closest('.ps-overlay, .ps-popup') !== null
  })

const HOME = 'a.roomtab[href="/"], .maintabbar a[href="/"]'

export const goHome = ({ s }: RoomPlayer) => s.locator(HOME).first().click()
export const goBack = ({ s, room }: RoomPlayer) =>
  s.locator(`a.roomtab[href="/${room}"]`).first().click()

/** Plays the player's first choice in Showdown until the client's log holds `line`. */
export async function playTo(player: RoomPlayer, line: string): Promise<void> {
  const { s, room, client } = player
  const flow = clientFlow(client)
  await expect
    .poll(
      async () => {
        const there = (await flow.log(s, room)).some((each) => each.startsWith(line))
        if (!there) await flow.send(s, '/choose default', room)
        return there
      },
      { timeout: 60_000, intervals: [1500], message: line },
    )
    .toBe(true)
}

/** Forfeits the battle; resolves once the client's log holds its end. */
export async function forfeit({ s, room, client }: RoomPlayer): Promise<void> {
  const flow = clientFlow(client)
  await flow.send(s, '/forfeit', room)
  await expect
    .poll(async () => (await flow.log(s, room)).some((each) => each.startsWith('|win|')))
    .toBe(true)
}
