// What the spec of the battle room in Showdown's own client shares (#247): a player at Team Preview
// with the add-on as the page server hands it out (live-room-stack.ts), and what the player does in
// Showdown around the frame. A drawn picture stands for the game (live-room-page.ts).
import { type Browser, type BrowserContext, expect, type FrameLocator } from '@playwright/test'

import { type BattlePreview, clientFlow, clientTab } from '../scripts/gen5-live-practice-client.ts'
import { showdownSetup } from '../scripts/gen5-live-practice-driver.ts'
import { packedTeams } from '../scripts/live-teams.ts'
import { roomGame } from '../src/web/addon/room-game.ts'
import type { Box } from '../src/web/addon/room-place.ts'
import { drawGame, type FakeGame, type RoomPage } from './live-room-page.ts'
import { frameFault, type RoomWindow, type Screens, seen } from './live-room-seen.ts'
import { countLoads, framePage, type RoomStack } from './live-room-stack.ts'
import { BATTLE_IN_SCENE } from './live-room-windows.ts'
import { type CLIENT_OBJECT, openTabs, type Tabs } from './live-tabs.ts'

export type Client = keyof typeof CLIENT_OBJECT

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
  irvKeys: string[]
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

/** What a player's browser brings beside the drawn game: the battle's format, and what it holds
 * before the first tab opens. */
interface AtOptions extends FakeGame {
  readonly format?: string
  /** The team's members that lead, by place; a double names two. */
  readonly places?: readonly number[]
  readonly before?: (context: BrowserContext) => Promise<void>
}

function teamOf(format: string) {
  const team = packedTeams().find((each) => each.format === format)
  if (team === undefined) throw new Error(`no sample team of ${format}`)
  return team
}

export async function atPreview(
  browser: Browser,
  { page, script }: RoomStack,
  client: Client,
  { format = 'gen5ou', places, before, ...drawn }: AtOptions = {},
): Promise<RoomPlayer> {
  const { origin, origins, sockets } = showdownSetup(client, page)
  // The header says `@noframes`: the add-on never runs in our page's frame.
  const topOnly = `if (window === window.top) {\n${script}\n}`
  const tabs = await openTabs(browser, topOnly, origins, { sockets })
  await before?.(tabs.context)
  await drawGame(tabs.context, drawn)
  const loads = countLoads(tabs.context, framePage(page, roomGame(`battle-${format}-1`)?.page))
  const found = await clientTab(client, origin, teamOf(format), places).preview(tabs, '')
  const { s } = found
  await s.setViewportSize({ width: 1600, height: 900 })
  const game = s.frameLocator('#irv-room iframe')
  const inFrame = { page: s, game, faults: [] }
  return { ...found, client, tabs, game, inFrame, loads }
}

/** Ends the player's battle and brings the same browser to Team Preview of another, in a new tab. */
export async function nextPreview(
  { page }: RoomStack,
  player: RoomPlayer,
  format = 'gen5ou',
): Promise<RoomPlayer> {
  await forfeit(player)
  await player.s.close()
  // The login's cookie would give the name back, and the new tab takes it anew.
  await player.tabs.context.clearCookies()
  const { origin } = showdownSetup(player.client, page)
  const found = await clientTab(player.client, origin, teamOf(format)).preview(player.tabs, '')
  const { s } = found
  await s.setViewportSize({ width: 1600, height: 900 })
  const game = s.frameLocator('#irv-room iframe')
  return { ...player, ...found, game, inFrame: { page: s, game, faults: [] } }
}

export const button = ({ s }: RoomPlayer) => s.locator('#irv-play')

/** The frame stands on the scene: with both screens on it alone before the lead, else down to the
 * room's foot. */
export async function onScene(
  player: RoomWindow,
  begun: boolean,
  message: string,
  screens: Screens = 2,
): Promise<void> {
  await expect
    .poll(async () => frameFault(await seen(player), begun, screens) ?? 'on the scene', { message })
    .toBe('on the scene')
}

/** The frame with the top screen ends above Showdown's buttons, at any turn (#257). */
export const topOnScene = (player: RoomWindow, message: string) =>
  onScene(player, true, message, 'top')

/** Goes from the top screen to both, as the player does. */
export const bothScreens = ({ game }: Pick<RoomPlayer, 'game'>) =>
  game.getByRole('button', { name: 'Both screens' }).click()

/** Goes to both screens one above the other, down to the room's foot: in a window wider than 4:3
 * they come beside each other on the scene (#257). */
export async function stackedScreens(player: Pick<RoomPlayer, 'game'>): Promise<void> {
  await bothScreens(player)
  await player.game.getByRole('button', { name: 'Stacked' }).click()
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
        querySelector(selector: string): { getBoundingClientRect(): Box }
        elementFromPoint(x: number, y: number): { closest(selector: string): unknown } | null
      }
    }
    const { left, top, width, height } = document.querySelector('#irv-room').getBoundingClientRect()
    const under = document.elementFromPoint(left + width / 2, top + height / 2)
    return under !== null && under.closest('.ps-overlay, .ps-popup') !== null
  })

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

/** Forfeits the battle; resolves once the client's log holds its end. A window that closes before
 * that can leave the battle open, and the server puts the next test's player of the same name into
 * it, where the room covers the client's menu. */
export async function forfeit({
  s,
  room,
  client,
}: Pick<RoomPlayer, 's' | 'room' | 'client'>): Promise<void> {
  const flow = clientFlow(client)
  await flow.send(s, '/forfeit', room)
  await expect
    .poll(async () => (await flow.log(s, room)).some((each) => each.startsWith('|win|')), {
      timeout: 60_000,
      message: `the end of ${room} after the forfeit`,
    })
    .toBe(true)
}

/** The ways Showdown's new client comes to draw the lead's buttons into the scene: a window too low
 * for them under it, and a layout of the player's choice in a high one. */
export const IN_SCENE = [
  { how: 'in a low window', size: { width: 1280, height: 560 }, layout: null },
  {
    how: 'by an overlay layout in a high window',
    size: { width: 1600, height: 900 },
    layout: 'side-by-side-overlay',
  },
] as const

/** The first of the lead's buttons where the new client draws them into the scene. */
export const leadInScene = ({ s, room }: RoomPlayer) =>
  s.locator(`#room-${room} .overlay-controls .switchmenu button[data-cmd^="/switch "]`).first()

/** Gives Showdown's window `way` of drawing the controls, at Team Preview. */
export async function drawInScene(player: RoomPlayer, way: (typeof IN_SCENE)[number]) {
  await player.s.setViewportSize(way.size)
  await setLayout(player, way.layout)
  await expect(leadInScene(player)).toBeVisible()
}

/** The frame is gone from the lead's buttons, and the first takes the player's press. */
export async function pickLeadInScene(player: RoomPlayer): Promise<void> {
  await expect.poll(async () => (await seen(player)).frame).toBeUndefined()
  expect(await seen(player)).toMatchObject({ line: false, muted: false })
  // A click that anything of ours lay over would wait here.
  await leadInScene(player).click({ timeout: 10_000 })
}

/** "Battle" among the buttons the new client draws into the scene. It opens on this menu at times,
 * as after a reload, with the moves behind it. */
export const battleInScene = ({ s, room }: RoomWindow) =>
  s.locator(`#room-${room} ${BATTLE_IN_SCENE}`)

/** Picks the first move behind "Battle", as the player does. */
export async function pickMoveInScene(player: RoomWindow): Promise<void> {
  const { s, room } = player
  const move = s.locator(`#room-${room} .overlay-controls button.movebutton:not(.disabled)`).first()
  // A click that anything of ours lay over would wait here.
  await battleInScene(player).click({ timeout: 10_000 })
  await move.click({ timeout: 10_000 })
}

/** Writes a turn number of three digits into Showdown's scene, and tells how far under it the
 * add-on's button begins; negative where the two lie over each other. */
const clearOfTurn = ({ s, room }: RoomPlayer): Promise<number> =>
  s.evaluate((id) => {
    interface Mark {
      textContent: string
      getBoundingClientRect(): { top: number; bottom: number }
    }
    const { document } = globalThis as unknown as {
      document: { querySelector(selector: string): Mark }
    }
    const turn = document.querySelector(`#room-${id} .turn`)
    turn.textContent = 'Turn 100'
    const button = document.querySelector('#irv-play').getBoundingClientRect()
    return button.top - turn.getBoundingClientRect().bottom
  }, room)

/** The windows that "Turn 100" is measured in: a full screen, one that scales the scene, and half a
 * screen. */
export const TURN_WINDOWS = [
  [1600, 900],
  [900, 600],
  [768, 729],
] as const

/** The add-on's button begins under "Turn 100" in each of the windows, and the run prints by how
 * much. Leaves the window at 1600 x 900. */
export async function expectClearOfTurn(player: RoomPlayer): Promise<void> {
  const { s, client, room } = player
  await expect(s.locator(`#room-${room} .turn`)).toBeVisible({ timeout: 60_000 })
  for (const [width, height] of TURN_WINDOWS) {
    await s.setViewportSize({ width, height })
    const message = `${client} client, ${String(width)} wide`
    await expect.poll(() => clearOfTurn(player), { message }).toBeGreaterThanOrEqual(0)
    process.stdout.write(`Turn 100, ${message}: ${String(await clearOfTurn(player))} px free\n`)
  }
  await s.setViewportSize({ width: 1600, height: 900 })
}
