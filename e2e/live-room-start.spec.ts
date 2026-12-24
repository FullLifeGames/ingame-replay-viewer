// Two windows of Showdown on one PC (#247), in Chromium and Firefox with each of Showdown's clients:
// from /start one window with the add-on and one without, each with a name and the sample teams; Red
// challenges Blue through the client's own forms, and "Play in Black 2" stands in Red's window
// alone. A second visit keeps a changed name and a changed team. No game starts.
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'

import { clientFlow } from '../scripts/gen5-live-practice-client.ts'
import { CLIENT_PATHS } from '../scripts/live-client.ts'
import { outputFaults } from '../scripts/live-client-outputs.ts'
import { unexpectedRefusals } from '../scripts/live-refused.ts'
import { TEAMS_KEY, teamLine } from '../scripts/live-team-line.ts'
import { packedTeams } from '../scripts/live-teams.ts'
import { type RoomStack, startRoomStack, stopRoomStack } from './live-room-showdown.ts'
import { battle, bothWindows, named, onePc } from './live-room-windows.ts'

test.skip(
  !existsSync(join(CLIENT_PATHS.server, 'dist')) || outputFaults(CLIENT_PATHS.client).length > 0,
  'no local Showdown server or client: node scripts/live-server.ts --fetch, then node scripts/live-client.ts --fetch',
)

test.describe.configure({ timeout: 300_000 })

let stack: RoomStack

test.beforeAll(async () => {
  test.setTimeout(300_000)
  stack = await startRoomStack()
})

test.afterAll(async () => {
  await stopRoomStack(stack)
})

const teamsOf = (page: Page) =>
  page.evaluate(
    (key) =>
      (globalThis as unknown as { localStorage: { getItem(k: string): string } }).localStorage
        .getItem(key)
        .split('\n'),
    TEAMS_KEY,
  )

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
    const { tabs, errors } = await onePc(stack, browser, client)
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
