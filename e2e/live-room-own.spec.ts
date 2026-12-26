// The player's own pick among Showdown's buttons (#247), in Showdown's own client, old and new, in
// Chromium and Firefox: a click on a move brings the line into the frame, Cancel takes it away, and
// a pick from the page replaces it. Over the top screen the click needs no change of view, and the
// line is that view's own (#257). The page also hears of a Cancel, and that Showdown refused one
// (#260). Red plays in the window with the add-on against Blue in a second
// window, who picks nothing, so the turn stays open. A drawn picture stands for the game, which
// hands out no pick: the page's own pick goes out through its `irvAddon`, and the line a pick of
// Black 2 leaves is in live-player-above.test.ts.
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type FrameLocator, type Page, test } from '@playwright/test'

import { clientFlow } from '../scripts/gen5-live-practice-client.ts'
import { CLIENT_PATHS } from '../scripts/live-client.ts'
import { outputFaults } from '../scripts/live-client-outputs.ts'
import { unexpectedRefusals } from '../scripts/live-refused.ts'
import { packedTeams } from '../scripts/live-teams.ts'
import { drawGame, pickFile } from './live-room-page.ts'
import { bothScreens } from './live-room-showdown.ts'
import { type RoomStack, startRoomStack, stopRoomStack } from './live-room-stack.ts'
import { battle, bothWindows, onePc, SHOWDOWN_BUTTONS } from './live-room-windows.ts'

const OWN_TOP = 'You picked on Showdown. Waiting for the other player.'
const PICK = "Pick below, on Showdown's buttons."
const OWN = 'You picked on Showdown. A pick here replaces it.'
const SHOWDOWNS_VIEW = "Back to Showdown's view"
const STEP = { timeout: 60_000 }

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

/** What the add-on of the frame's page reads and sends, and the client's open request. */
interface Scope {
  irvAddon: {
    choose(choice: string): number
    sent(): { refused?: string } | undefined
    battle(): { own?: number; undone?: number } | undefined
    onChange(listener: () => void): void
  }
  gen5: { live: { progress: () => unknown } }
  /** Each `undone` that the page heard. */
  irvUndone: (number | undefined)[]
  app?: { rooms: Record<string, { request?: { rqid: number } }> }
  PS?: { rooms: Record<string, { request?: { rqid: number } }> }
}

const requestOf = (page: Page, room: string) =>
  page.evaluate((id) => {
    const { app, PS } = globalThis as unknown as Scope
    return (app ?? PS)?.rooms[id]?.request?.rqid
  }, room)

/** Red's turn 1 with the game in the room. */
async function gameAtTurnOne(red: Page): Promise<FrameLocator> {
  const game = red.frameLocator('#irv-room iframe')
  await red.locator('#irv-play').click()
  await expect(game.locator('#room-back')).toBeEnabled(STEP)
  await pickFile({ page: red, game, faults: [] })
  await expect(game.locator('#game canvas')).toBeVisible(STEP)
  return game
}

/** Clicks `selector` in Showdown's view, then goes back to the game. */
async function inShowdown(red: Page, game: FrameLocator, selector: string): Promise<void> {
  await game.getByRole('button', { name: SHOWDOWNS_VIEW }).click()
  await red.locator(selector).first().click(STEP)
  await red.locator('#irv-play').click()
}

/** The bar's line over the top screen, with the click on Showdown's own button and no change of view;
 * then both screens. */
async function overTheTop(
  red: Page,
  game: FrameLocator,
  { moves, cancel }: { moves: string; cancel: string },
): Promise<void> {
  const line = game.locator('#above-game p')
  // The drawn game never reaches its menu, so the page's own word for one stands in.
  await game.locator('html').evaluate(() => {
    const { live } = (globalThis as unknown as Scope).gen5
    live.progress = () => ({ phase: 'menu', menu: 'turn', builds: 1 })
  })
  const where = game.locator('#room-where')
  await expect(where).toHaveText(PICK, STEP)
  await expect(game.locator('#room-lines #status')).toBeHidden()
  await red.locator(moves).first().click(STEP)
  await expect(line).toHaveText(OWN_TOP, STEP)
  await expect(where).toBeHidden()
  await red.locator(cancel).first().click(STEP)
  await expect(line).toHaveText('', STEP)
  await expect(where).toBeVisible()
  await bothScreens({ game })
  await expect(where).toHaveText('')
}

const undoneNow = (game: FrameLocator) =>
  game.locator('html').evaluate(() => (globalThis as unknown as Scope).irvAddon.battle()?.undone)

/** A Cancel that Showdown refuses, here for a turn that has passed: the page hears of it, and the
 * pick stands again. */
async function refusedCancel(game: FrameLocator, cancel: () => Promise<void>): Promise<void> {
  const page = game.locator('html')
  await page.evaluate(() => {
    const scope = globalThis as unknown as Scope
    scope.irvUndone = []
    scope.irvAddon.onChange(() => {
      scope.irvUndone.push(scope.irvAddon.battle()?.undone)
    })
  })
  await cancel()
  const heard = () => page.evaluate(() => (globalThis as unknown as Scope).irvUndone)
  await expect.poll(async () => (await heard()).some((each) => each !== undefined)).toBe(true)
  await expect.poll(() => undoneNow(game)).toBeUndefined()
}

for (const client of ['old', 'new'] as const) {
  test(`says that the player picked among the ${client} client's buttons`, async ({ browser }) => {
    const { tabs, errors } = await onePc(stack, browser, client)
    await drawGame(tabs.context)
    const [team] = packedTeams()
    if (team === undefined) throw new Error('no sample team')
    const { red, blue } = await bothWindows(tabs)
    await battle(client, red, blue, team)
    const room = new URL(red.url()).pathname.slice(1)
    const game = await gameAtTurnOne(red)
    const line = game.locator('#above-game p')
    const own = () =>
      game.locator('html').evaluate(() => (globalThis as unknown as Scope).irvAddon.battle()?.own)
    const rqid = await requestOf(red, room)
    const { moves, cancel } = SHOWDOWN_BUTTONS[client]

    await test.step('over the top screen the line follows a pick and its Cancel', async () => {
      await overTheTop(red, game, { moves, cancel })
    })

    await test.step('a click on a move brings the line into the frame', async () => {
      await expect(line).toHaveText('')
      await inShowdown(red, game, moves)
      await expect(line).toHaveText(OWN, STEP)
      expect(await own()).toBe(rqid)
    })

    await test.step('Cancel takes it away', async () => {
      await inShowdown(red, game, cancel)
      await expect(line).toHaveText('', STEP)
      expect(await own()).toBeUndefined()
    })

    await test.step('a pick from the page replaces the one made on Showdown', async () => {
      await inShowdown(red, game, moves)
      await expect(line).toHaveText(OWN, STEP)
      await game.locator('html').evaluate((_, id) => {
        ;(globalThis as unknown as Scope).irvAddon.choose(`move 1|${String(id)}`)
      }, rqid)
      await expect(line).toHaveText('', STEP)
      expect(await own()).toBeUndefined()
      const sent = () =>
        game.locator('html').evaluate(() => (globalThis as unknown as Scope).irvAddon.sent())
      expect(await sent()).toBeDefined()
      expect((await sent())?.refused).toBeUndefined()
    })

    await test.step('Cancel of the page’s pick reaches the page, and the next pick ends it', async () => {
      expect(await undoneNow(game)).toBeUndefined()
      await inShowdown(red, game, cancel)
      await expect.poll(() => undoneNow(game)).toBe(rqid)
      await inShowdown(red, game, moves)
      await expect.poll(own).toBe(rqid)
      expect(await undoneNow(game)).toBeUndefined()
    })

    // Last: the new client shows its moves again after a refusal, with no Cancel, as if no pick
    // stood.
    await test.step('a Cancel that Showdown refuses brings it back', async () => {
      await refusedCancel(game, () => clientFlow(client).send(red, '/undo |1', room))
      await expect(line).toHaveText(OWN, STEP)
      expect(await own()).toBe(rqid)
    })

    await clientFlow(client).send(red, '/forfeit', room)
    expect(unexpectedRefusals(stack.live.showdown.refused())).toEqual([])
    expect(tabs.aborted).toEqual([])
    expect([...tabs.errors, ...errors]).toEqual([])
    await tabs.context.close()
  })
}
