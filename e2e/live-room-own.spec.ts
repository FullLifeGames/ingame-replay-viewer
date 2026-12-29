// The player's own pick among Showdown's buttons (#247), in Showdown's own client, old and new, in
// Chromium and Firefox: a click on a move brings the line into the frame, Cancel takes it away, and
// a pick from the page replaces it. After a pick from the page alone, a click on another move
// replaces that one in turn (#260). Over the top screen the click needs no change of view, and the
// line is that view's own (#257). The page also hears of a Cancel, and that Showdown refused one
// (#260). Red plays in the window with the add-on against Blue in a second
// window, who picks nothing, so the turn stays open. A drawn picture stands for the game, which
// hands out no pick: the page's own pick goes out through its `irvAddon`, and the line a pick of
// Black 2 leaves is in live-player-above.test.ts.
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { type Browser, expect, type FrameLocator, type Page, test } from '@playwright/test'

import { clientFlow } from '../scripts/gen5-live-practice-client.ts'
import type { RealClient } from '../scripts/gen5-live-practice-driver.ts'
import { CLIENT_PATHS } from '../scripts/live-client.ts'
import { outputFaults } from '../scripts/live-client-outputs.ts'
import { unexpectedRefusals } from '../scripts/live-refused.ts'
import { shownIn } from '../scripts/live-room-log.ts'
import { packedTeams } from '../scripts/live-teams.ts'
import { drawGame, pickFile, type RoomPage, rowsOf } from './live-room-page.ts'
import { bothScreens } from './live-room-showdown.ts'
import { type RoomStack, startRoomStack, stopRoomStack } from './live-room-stack.ts'
import { battle, bothWindows, onePc, SHOWDOWN_BUTTONS } from './live-room-windows.ts'

const OWN_TOP = 'You picked on Showdown. Waiting for the other player.'
const PICK = "Pick below, on Showdown's buttons."
const OWN = 'You picked on Showdown. Waiting for the other player. A pick here replaces it.'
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
    battle(): { own?: number; undone?: number; messages: readonly string[] } | undefined
    onChange(listener: () => void): void
  }
  gen5: { live: { progress: () => unknown } }
  /** Each `undone` that the page heard. */
  irvUndone: (number | undefined)[]
  app?: { rooms: Record<string, { request?: Asked }> }
  PS?: { rooms: Record<string, { request?: Asked }> }
}

/** What the spec reads of the client's open request. */
interface Asked {
  rqid: number
  side: { id: string }
  active: { moves: { move?: string; name?: string }[] }[]
}

const requestOf = (page: Page, room: string) =>
  page.evaluate((id) => {
    const { app, PS } = globalThis as unknown as Scope
    return (app ?? PS)?.rooms[id]?.request?.rqid
  }, room)

/** The player's side, and the name of the move at `place` of the open request, from 0. */
const askedMove = (page: Page, room: string, place: number) =>
  page.evaluate(
    ([id, at]) => {
      const { app, PS } = globalThis as unknown as Scope
      const request = (app ?? PS)?.rooms[id]?.request
      if (!request) throw new Error('no open request')
      const move = request.active[0]?.moves[at]
      return { side: request.side.id, name: move?.name ?? move?.move ?? '' }
    },
    [room, place] as const,
  )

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

/** The line of the player's pick stands whole in the bar, in a large window and in a small one. */
async function wholeInBar(red: Page, game: FrameLocator): Promise<void> {
  const before = red.viewportSize()
  for (const [width, height] of [
    [1280, 720],
    [1600, 900],
  ] as const) {
    await red.setViewportSize({ width, height })
    // The frame moves to the scene at the add-on's next look.
    await red.waitForTimeout(800)
    const seen = await rowsOf({ game } as RoomPage, '#above-game p')
    const at = `${String(width)} x ${String(height)}: ${JSON.stringify(seen)}`
    expect(seen.rows, at).toBeGreaterThan(0)
    expect(seen.above, at).toBeLessThanOrEqual(0)
    expect(seen.below, at).toBeLessThanOrEqual(0)
    expect(seen.inBar, at).toBe(true)
  }
  if (before !== null) await red.setViewportSize(before)
}

/** A battle between Red and Blue at turn 1, with the drawn game in Red's room. */
async function atBattle(browser: Browser, client: RealClient) {
  const { tabs, errors } = await onePc(stack, browser, client)
  await drawGame(tabs.context)
  const [team] = packedTeams()
  if (team === undefined) throw new Error('no sample team')
  const { red, blue } = await bothWindows(tabs)
  await battle(client, red, blue, team)
  const room = new URL(red.url()).pathname.slice(1)
  const game = await gameAtTurnOne(red)
  return { tabs, errors, red, blue, room, game }
}

/** Ends the battle, and holds that nothing outside the client's own went wrong. */
async function leave(client: RealClient, at: Awaited<ReturnType<typeof atBattle>>): Promise<void> {
  await clientFlow(client).send(at.red, '/forfeit', at.room)
  expect(unexpectedRefusals(stack.live.showdown.refused())).toEqual([])
  expect(at.tabs.aborted).toEqual([])
  expect([...at.tabs.errors, ...at.errors]).toEqual([])
  await at.tabs.context.close()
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
    const at = await atBattle(browser, client)
    const { red, room, game } = at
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
      await wholeInBar(red, game)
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

    await leave(client, at)
  })

  // Scene: you picked in the game and think again. The client never heard of that pick, so it shows
  // its moves and no Cancel.
  test(`plays another move clicked among the ${client} client's buttons after a pick from the page`, async ({
    browser,
  }) => {
    const at = await atBattle(browser, client)
    const { red, blue, room, game } = at
    const buttons = SHOWDOWN_BUTTONS[client]
    const { moves, cancel } = buttons
    const rqid = await requestOf(red, room)
    const second = await askedMove(red, room, 1)
    expect(second.name).not.toBe((await askedMove(red, room, 0)).name)
    const addon = () =>
      game.locator('html').evaluate(() => {
        const { irvAddon } = globalThis as unknown as Scope
        const heard = irvAddon.battle()
        return {
          sent: irvAddon.sent(),
          own: heard?.own,
          errors: (heard?.messages ?? []).filter((each) => each.includes('|error|')),
        }
      })

    await game.locator('html').evaluate((_, id) => {
      ;(globalThis as unknown as Scope).irvAddon.choose(`move 1|${String(id)}`)
    }, rqid)
    await expect.poll(async () => (await addon()).sent).toBeDefined()
    await game.getByRole('button', { name: SHOWDOWNS_VIEW }).click()
    await expect(red.locator(buttons.move(1))).toBeVisible()
    await expect(red.locator(buttons.move(2))).toBeVisible()
    await expect(red.locator(cancel)).toHaveCount(0)

    await red.locator(buttons.move(2)).click(STEP)
    await expect(red.locator(cancel).first()).toBeVisible(STEP)
    await expect.poll(async () => (await addon()).own).toBe(rqid)

    await blue.locator(moves).first().click(STEP)
    // Blue's window knows nothing of our page.
    await expect
      .poll(async () => shownIn(await clientFlow(client).log(blue, room), 1, second.side), STEP)
      .toEqual({ kind: 'move', name: second.name })
    const after = await addon()
    expect(after.sent?.refused).toBeUndefined()
    expect(after.errors).toEqual([])
    await leave(client, at)
  })
}
