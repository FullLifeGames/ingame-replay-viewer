// Two windows of Showdown's client on one PC (#247), as the specs of the battle room drive them:
// your window with the add-on and your friend's without, both from the start page, and a battle
// between Red and Blue. A friend who picks nothing leaves your own pick standing.
import { type Browser, expect, type Page } from '@playwright/test'

import { battleRoom, clientFlow } from '../scripts/gen5-live-practice-client.ts'
import { type RealClient, socketOf } from '../scripts/gen5-live-practice-driver.ts'
import { watchPageErrors } from '../scripts/live-silent-sounds.ts'
import type { PackedTeam } from '../scripts/live-teams.ts'
import { PAGE, PORTS, type RoomStack } from './live-room-showdown.ts'
import { openTabs, type Tabs } from './live-tabs.ts'

const HOST = `127.0.0.1:${String(PORTS.client)}`
const FRIEND_HOST = `127.0.0.1:${String(PORTS.friend)}`
export const YOU = `http://${HOST}`
export const FRIEND = `http://${FRIEND_HOST}`
const STEP = { timeout: 60_000 }

/** The browser of one PC: the add-on in every window of your port, and nowhere else. */
export async function onePc({ script }: RoomStack, browser: Browser, client: RealClient) {
  const origins = [PAGE, YOU, FRIEND]
  const sockets = [socketOf(client, HOST), socketOf(client, FRIEND_HOST)]
  // The header says `@noframes`.
  const topOnly = `if (window === window.top) {\n${script}\n}`
  const tabs = await openTabs(browser, topOnly, origins, { sockets })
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

/** The window the start page's link `words` opens, at the client. */
export async function openWindow(start: Page, words: string, origin: string): Promise<Page> {
  const opened = start.context().waitForEvent('page')
  await start.getByRole('link', { name: words, exact: true }).click()
  const page = await opened
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.waitForURL(`${origin}/`, STEP)
  return page
}

export const named = (page: Page, name: string) =>
  expect(page.locator('.usernametext').filter({ hasText: name })).toBeVisible(STEP)

/** The start page, and both windows from its two links, named and with teams. */
export async function bothWindows(tabs: Tabs) {
  const start = await tabs.context.newPage()
  await start.goto(`${YOU}/start`)
  const blue = await openWindow(start, 'Your friend’s window', FRIEND)
  const red = await openWindow(start, 'Your window', YOU)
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
  for (const page of [red, blue]) {
    await page.waitForURL(battleRoom(team.format), STEP)
    await page.locator(flow.lead(0)).first().click(STEP)
  }
  // The turn comes once both leads are picked.
  for (const page of [red, blue]) {
    await expect(page.locator(flow.controls).first()).toBeVisible(STEP)
  }
}
