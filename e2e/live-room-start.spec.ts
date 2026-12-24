// Two windows of Showdown on one PC (#247), in Chromium and Firefox with each of Showdown's clients:
// from /start one window with the add-on and one without, each with a name and the sample teams; Red
// challenges Blue through the client's own forms, and "Play in Black 2" stands in Red's window
// alone. A second visit keeps a changed name and a changed team. No game starts.
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { type Browser, expect, type Page, test } from '@playwright/test'

import { battleRoom, clientFlow } from '../scripts/gen5-live-practice-client.ts'
import { type RealClient, socketOf } from '../scripts/gen5-live-practice-driver.ts'
import { CLIENT_PATHS } from '../scripts/live-client.ts'
import { outputFaults } from '../scripts/live-client-outputs.ts'
import { unexpectedRefusals } from '../scripts/live-refused.ts'
import { TEAMS_KEY, teamLine } from '../scripts/live-team-line.ts'
import { type PackedTeam, packedTeams } from '../scripts/live-teams.ts'
import { PAGE, PORTS, type RoomStack, startRoomStack, stopRoomStack } from './live-room-showdown.ts'
import { openTabs, type Tabs } from './live-tabs.ts'

test.skip(
  !existsSync(join(CLIENT_PATHS.server, 'dist')) || outputFaults(CLIENT_PATHS.client).length > 0,
  'no local Showdown server or client: node scripts/live-server.ts --fetch, then node scripts/live-client.ts --fetch',
)

test.describe.configure({ timeout: 300_000 })

const HOST = `127.0.0.1:${String(PORTS.client)}`
const FRIEND_HOST = `127.0.0.1:${String(PORTS.friend)}`
const YOU = `http://${HOST}`
const FRIEND = `http://${FRIEND_HOST}`
const STEP = { timeout: 60_000 }

let stack: RoomStack

test.beforeAll(async () => {
  test.setTimeout(300_000)
  stack = await startRoomStack()
})

test.afterAll(async () => {
  await stopRoomStack(stack)
})

/** The browser of one PC: the add-on in every window of your port, and nowhere else. */
async function onePc(browser: Browser, client: RealClient) {
  const origins = [PAGE, YOU, FRIEND]
  const sockets = [socketOf(client, HOST), socketOf(client, FRIEND_HOST)]
  // The header says `@noframes`.
  const script = `if (window === window.top) {\n${stack.script}\n}`
  const tabs = await openTabs(browser, script, origins, { sockets })
  await tabs.everyWindowAt(YOU)
  const cookies = clientFlow(client).cookies.map((cookie) => ({ ...cookie, url: YOU }))
  await tabs.context.addCookies(cookies)
  const errors: string[] = []
  tabs.context.on('page', (page) => {
    page.on('pageerror', (error) => errors.push(error.message))
  })
  return { tabs, errors }
}

/** The window the start page's link `words` opens, at the client. */
async function openWindow(start: Page, words: string, origin: string): Promise<Page> {
  const opened = start.context().waitForEvent('page')
  await start.getByRole('link', { name: words, exact: true }).click()
  const page = await opened
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.waitForURL(`${origin}/`, STEP)
  return page
}

const named = (page: Page, name: string) =>
  expect(page.locator('.usernametext').filter({ hasText: name })).toBeVisible(STEP)

const teamsOf = (page: Page) =>
  page.evaluate(
    (key) =>
      (globalThis as unknown as { localStorage: { getItem(k: string): string } }).localStorage
        .getItem(key)
        .split('\n'),
    TEAMS_KEY,
  )

/** The start page, and both windows from its two links, named and with teams. */
async function bothWindows(tabs: Tabs) {
  const start = await tabs.context.newPage()
  await start.goto(`${YOU}/start`)
  const blue = await openWindow(start, 'Your friend’s window', FRIEND)
  const red = await openWindow(start, 'Your window', YOU)
  return { start, red, blue }
}

/** Red challenges Blue with `team`, Blue accepts, and both pick their first Pokémon. */
async function battle(client: RealClient, red: Page, blue: Page, team: PackedTeam) {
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

/** Takes the name Alice as the client's "Choose name" does, by the login's own act, and leaves one
 * team of the player's own, as the teambuilder saves it. */
async function change(page: Page, team: string): Promise<void> {
  await page.evaluate(
    async ([key, line]) => {
      const form = new URLSearchParams({
        act: 'getassertion',
        userid: 'alice',
        name: 'Alice',
        challstr: '4|abc',
      })
      await fetch('/~~local/action.php', { method: 'POST', body: form })
      const scope = globalThis as unknown as {
        localStorage: { setItem(k: string, v: string): void }
      }
      scope.localStorage.setItem(key, line)
    },
    [TEAMS_KEY, team] as const,
  )
}

for (const client of ['old', 'new'] as const) {
  test(`plays two windows of the ${client} client from the start page`, async ({ browser }) => {
    const { tabs, errors } = await onePc(browser, client)
    const [team] = packedTeams()
    if (team === undefined) throw new Error('no sample team')
    const { start, red, blue } = await bothWindows(tabs)

    await test.step('the add-on does nothing on the start page', async () => {
      await expect(start.getByRole('link', { name: 'Your window', exact: true })).toBeVisible()
      await expect(start.locator('#irv-play')).toHaveCount(0)
    })

    await test.step('each window has its name and the sample teams', async () => {
      await named(red, 'Red')
      await named(blue, 'Blue')
      for (const page of [red, blue])
        expect(await teamsOf(page)).toEqual(packedTeams().map(teamLine))
    })

    await test.step('the battle: the button stands in your window alone', async () => {
      await battle(client, red, blue, team)
      await expect(red.locator('#irv-play')).toHaveText('Play in Black 2')
      await expect(red.locator('#irv-play')).toBeVisible()
      await expect(blue.locator('#irv-play')).toHaveCount(0)
    })

    await test.step('a second visit keeps a changed name and a changed team', async () => {
      await clientFlow(client).send(red, '/forfeit', new URL(red.url()).pathname.slice(1))
      const own = teamLine({ ...team, name: 'My own team' })
      await change(red, own)
      await red.close()
      await blue.close()
      const again = await bothWindows(tabs)
      await named(again.red, 'Alice')
      await named(again.blue, 'Blue')
      expect(await teamsOf(again.red)).toEqual([own])
    })

    expect(unexpectedRefusals(stack.live.showdown.refused())).toEqual([])
    expect(tabs.aborted).toEqual([])
    expect([...tabs.errors, ...errors]).toEqual([])
    await tabs.context.close()
  })
}
