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

const HOST = `127.0.0.1:${String(PORTS.client)}`
const FRIEND_HOST = `127.0.0.1:${String(PORTS.friend)}`
export const YOU = `http://${HOST}`
export const FRIEND = `http://${FRIEND_HOST}`
const STEP = { timeout: 60_000 }

/** Showdown's own buttons at an open request that take a click: every move, the move at `place` of
 * the menu from 1, every Pokémon to send in, and the Cancel after a pick. */
export const SHOWDOWN_BUTTONS: Record<
  RealClient,
  { moves: string; move(place: number): string; switches: string; cancel: string }
> = {
  old: {
    moves: '.battle-controls button[name="chooseMove"]:not([disabled])',
    move: (place) => `.battle-controls button[name="chooseMove"][value="${String(place)}"]`,
    switches: '.battle-controls button[name="chooseSwitch"]',
    cancel: '.battle-controls button[name="undoChoice"]',
  },
  new: {
    moves: '.battle-controls button.movebutton[data-cmd^="/move "]:not(.disabled)',
    move: (place) => `.battle-controls button.movebutton[data-cmd="/move ${String(place)}"]`,
    switches: '.battle-controls .switchmenu button[data-cmd^="/switch "]:not(.disabled)',
    cancel: '.battle-controls button[data-cmd="/cancel"]',
  },
}

/** Gives a window of Showdown its size. */
export type SetSize = (page: Page, size: Size) => Promise<void>
const setViewport: SetSize = (page, size) => page.setViewportSize(size)

/** The browser of one PC: the add-on in every window of your port, and nowhere else. */
export async function onePc(
  { page, script }: RoomStack,
  browser: Browser,
  client: RealClient,
  context: BrowserContextOptions = {},
) {
  const origins = [page, YOU, FRIEND]
  const sockets = [socketOf(client, HOST), socketOf(client, FRIEND_HOST)]
  // The header says `@noframes`.
  const topOnly = `if (window === window.top) {\n${script}\n}`
  const tabs = await openTabs(browser, topOnly, origins, { sockets, context })
  await tabs.everyWindowAt(YOU)
  const cookies = clientFlow(client).cookies.map((cookie) => ({ ...cookie, url: YOU }))
  await tabs.context.addCookies(cookies)
  const errors: string[] = []
  const clients = [`${YOU}/`, `${FRIEND}/`]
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
export async function bothWindows(tabs: Tabs, setSize = setViewport) {
  const start = await tabs.context.newPage()
  await start.goto(`${YOU}/start`)
  const blue = await openWindow(start, 'Your friend’s window', FRIEND, setSize)
  const red = await openWindow(start, 'Your window', YOU, setSize)
  return { start, red, blue }
}

/** Red challenges Blue with `team`, Blue accepts, and both pick their first Pokémon. */
export async function battle(client: RealClient, red: Page, blue: Page, team: PackedTeam) {
  const flow = clientFlow(client)
  await flow.challenge(red, () => Promise.resolve(), team, 'Blue')
  const accept =
    client === 'old'
      ? '.pm-window-red button[name="acceptChallenge"]'
      : '#room-dm-red .challenge button[type="submit"]'
  await blue.locator(accept).first().click(STEP)
  await leads(client, [red, blue], team.format)
}

/** Both windows go to their new battle in `format`, past the room `last` they may still show, and
 * pick their first Pokémon. */
export async function leads(
  client: RealClient,
  windows: readonly Page[],
  format: string,
  last?: string,
): Promise<void> {
  const flow = clientFlow(client)
  const isNew = (url: URL) =>
    battleRoom(format).test(url.href) && (last === undefined || !url.pathname.endsWith(`/${last}`))
  for (const page of windows) {
    await page.waitForURL(isNew, STEP)
    await page.locator(flow.lead(0)).first().click(STEP)
  }
  // The turn comes once both leads are picked.
  for (const page of windows) await page.locator(flow.controls).first().waitFor(STEP)
}
