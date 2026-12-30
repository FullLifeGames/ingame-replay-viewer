// Two windows of Showdown's client on one PC (#247), as the specs of the battle room drive them:
// your window with the add-on and your friend's without, both from the start page, and a battle
// between Red and Blue. A friend who picks nothing leaves your own pick standing. The run with the
// real game (scripts/gen5-room-run.ts) plays through them too, in plain Node.
import type { Browser, BrowserContextOptions, Page } from '@playwright/test'

import { battleRoom, clientFlow } from '../scripts/gen5-live-practice-client.ts'
import { type RealClient, socketOf } from '../scripts/gen5-live-practice-driver.ts'
import { watchPageErrors } from '../scripts/live-silent-sounds.ts'
import type { PackedTeam } from '../scripts/live-teams.ts'
import type { Size } from '../src/web/addon/room-place.ts'
import { PORTS, type RoomStack } from './live-room-stack.ts'
import { openTabs, type Tabs } from './live-tabs.ts'

export const YOU = `http://127.0.0.1:${String(PORTS.client)}`
export const FRIEND = `http://127.0.0.1:${String(PORTS.friend)}`
const STEP = { timeout: 60_000 }

/** The addresses of Showdown's client: your window's and your friend's. */
export interface Windows {
  readonly you: string
  readonly friend: string
}
/** Both over plain http, as the client server listens. */
const PLAIN: Windows = { you: YOU, friend: FRIEND }

/** What the windows of one PC need of the stack; with `at`, the client's other addresses. */
type PcStack = Pick<RoomStack, 'page' | 'script'> & { readonly at?: Windows }

/** The socket `client` opens from a window at `origin`. */
export function windowSocket(client: RealClient, origin: string) {
  const { protocol, host, hostname } = new URL(origin)
  const scheme = protocol === 'https:' ? 'wss' : 'ws'
  // The old client leaves SockJS out for `localhost` and dials the plain socket (#260).
  if (client === 'old' && hostname === 'localhost') return `${scheme}://${host}/showdown/websocket`
  return socketOf(client, host, scheme)
}

/** Showdown's own buttons at an open request that take a click: every move, the move at `place` of
 * the menu from 1, every target of a double's move that stands, every Pokémon to send in, the one
 * at `place` of the request's party from 1, and the Cancel after a pick. */
export const SHOWDOWN_BUTTONS: Record<
  RealClient,
  {
    moves: string
    move(place: number): string
    targets: string
    switches: string
    switch(place: number): string
    cancel: string
  }
> = {
  old: {
    moves: '.battle-controls button[name="chooseMove"]:not([disabled])',
    move: (place) => `.battle-controls button[name="chooseMove"][value="${String(place)}"]`,
    // The foe's buttons come first; a fallen Pokémon's has no tooltip.
    targets: '.battle-controls button[name="chooseMoveTarget"][data-tooltip]',
    switches: '.battle-controls button[name="chooseSwitch"]',
    // The old client counts the party's places from 0.
    switch: (place) => `.battle-controls button[name="chooseSwitch"][value="${String(place - 1)}"]`,
    cancel: '.battle-controls button[name="undoChoice"]',
  },
  new: {
    moves: '.battle-controls button.movebutton[data-cmd^="/move "]:not(.disabled)',
    move: (place) => `.battle-controls button.movebutton[data-cmd="/move ${String(place)}"]`,
    // The foe's buttons come first; an empty place's has no icon.
    targets:
      '.battle-controls button[data-cmd^="/move "]:is([data-cmd*=" +"], [data-cmd*=" -"]):has(.picon)',
    switches: '.battle-controls .switchmenu button[data-cmd^="/switch "]:not(.disabled)',
    switch: (place) => `.battle-controls .switchmenu button[data-cmd="/switch ${String(place)}"]`,
    cancel: '.battle-controls button[data-cmd="/cancel"]',
  },
}

/** "Battle" among the buttons that the new client draws into the scene at a turn's request, with the
 * moves behind it. No button of `SHOWDOWN_BUTTONS` stands there then. */
export const BATTLE_IN_SCENE = '.overlay-controls button[data-cmd="/movemenu"]'

/** Gives a window of Showdown its size. */
export type SetSize = (page: Page, size: Size) => Promise<void>
const setViewport: SetSize = (page, size) => page.setViewportSize(size)

/** The browser of one PC: the add-on in every window of your port, and nowhere else. */
export async function onePc(
  { page, script, at = PLAIN }: PcStack,
  browser: Browser,
  client: RealClient,
  context: BrowserContextOptions = {},
) {
  const origins = [page, at.you, at.friend]
  const sockets = [windowSocket(client, at.you), windowSocket(client, at.friend)]
  // The header says `@noframes`.
  const topOnly = `if (window === window.top) {\n${script}\n}`
  const tabs = await openTabs(browser, topOnly, origins, { sockets, context })
  await tabs.everyWindowAt(at.you)
  // A cookie of the host, for every port and both schemes: not `url`, which over https would make it
  // one that the friend's window over http never gets.
  const { hostname: domain } = new URL(at.you)
  const cookies = clientFlow(client).cookies.map((cookie) => ({ ...cookie, domain, path: '/' }))
  await tabs.context.addCookies(cookies)
  const errors: string[] = []
  const clients = [`${at.you}/`, `${at.friend}/`]
  watchPageErrors(
    tabs.context,
    (url) => clients.some((each) => url.startsWith(each)),
    (message) => errors.push(message),
  )
  return { tabs, errors }
}

/** The window the start page's link `words` opens, at the client and with its name. Until the client
 * has its name it answers no command, and Chromium under this driver at times left a window
 * without one for good when the other window opened in that time. */
export async function openWindow(
  start: Page,
  words: string,
  origin: string,
  setSize = setViewport,
): Promise<Page> {
  const opened = start.context().waitForEvent('page')
  await start.getByRole('link', { name: words, exact: true }).click()
  const page = await opened
  await setSize(page, { width: 1280, height: 800 })
  await page.waitForURL(`${origin}/`, STEP)
  await page.locator('.usernametext').waitFor(STEP)
  return page
}

export const named = (page: Page, name: string) =>
  page.locator('.usernametext').filter({ hasText: name }).waitFor(STEP)

/** The start page, and both windows from its two links, named and with teams. */
export async function bothWindows(tabs: Tabs, setSize = setViewport, at = PLAIN) {
  const start = await tabs.context.newPage()
  await start.goto(`${at.you}/start`)
  const blue = await openWindow(start, 'Your friend’s window', at.friend, setSize)
  const red = await openWindow(start, 'Your window', at.you, setSize)
  return { start, red, blue }
}

/** Red challenges Blue with `team`, Blue accepts, and both pick at Team Preview the members at
 * `places` of the team, the first one by default. */
export async function battle(
  client: RealClient,
  red: Page,
  blue: Page,
  team: PackedTeam & { readonly places?: readonly number[] | undefined },
) {
  const flow = clientFlow(client)
  await flow.challenge(red, () => Promise.resolve(), team, 'Blue')
  const accept =
    client === 'old'
      ? '.pm-window-red button[name="acceptChallenge"]'
      : '#room-dm-red .challenge button[type="submit"]'
  await blue.locator(accept).first().click(STEP)
  await leads(client, [red, blue], { format: team.format, places: team.places })
}

/** The new battle that `leads` goes to: its format, the room that a window may still show from the
 * battle before, and the places of the team that Team Preview picks, the first one by default. */
export interface NewBattle {
  readonly format: string
  readonly last?: string | undefined
  readonly places?: readonly number[] | undefined
}

/** Both windows go to their new battle and pick their leads. */
export async function leads(
  client: RealClient,
  windows: readonly Page[],
  { format, last, places = [0] }: NewBattle,
): Promise<void> {
  const flow = clientFlow(client)
  const isNew = (url: URL) =>
    battleRoom(format).test(url.href) && (last === undefined || !url.pathname.endsWith(`/${last}`))
  for (const page of windows) {
    await page.waitForURL(isNew, STEP)
    for (const place of places) await page.locator(flow.lead(place)).first().click(STEP)
  }
  // The turn comes once both leads are picked.
  for (const page of windows) await page.locator(flow.controls).first().waitFor(STEP)
}
