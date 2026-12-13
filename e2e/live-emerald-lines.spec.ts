// The Emerald live page's loose ends (#194) in Chromium: the canvas keeps its place while the two
// lines above it fill, the result waits for the game's last turn, a second battle plays on the same
// page, and the L key shows what a move does and gives way to a pick made in the Showdown tab. The
// frames of LIVE_EMERALD_FRAMES stay out of the tracked tree (ADR 0002).
import { expect, type Locator, type Page, test } from '@playwright/test'

import { Gen9Game, setOf } from '../src/gen3/live-sim-testing.ts'
import { SAID } from '../src/web/practice/live-said.ts'
import { moveKeys } from '../scripts/wasm-run-choose-keys.ts'
import { type EmeraldBattle } from './live-emerald-battle.ts'
import { emeraldTabs } from './live-emerald-page.ts'
import { DUMP, missingForModule } from './wasm-hook.ts'

const opened = emeraldTabs()

/** Alice's Mewtwo against foes of level 1, at her first request for a move. */
function battle(foes: string[]): Gen9Game {
  const game = new Gen9Game(
    {
      p1: [setOf('Mewtwo', ['Psystrike', 'Splash']), setOf('Snorlax', ['Splash'])],
      p2: foes.map((species) => setOf(species, ['Splash'], 1)),
    },
    'gen9ou',
  )
  game.choose('team 1', 'team 1')
  return game
}

/** The canvas where the move description's window opens, as a picture. */
async function openWindow(page: Page): Promise<Buffer> {
  const box = await page.locator('#screen').boundingBox()
  if (box === null) throw new Error('the canvas is not on the page')
  return page.screenshot({
    clip: { x: box.x + 10, y: box.y + 140, width: 470, height: 180 },
  })
}

const top = async (screen: Locator): Promise<number> => (await screen.boundingBox())?.y ?? -1

/** The last move of a battle: the page names the winner only once the game played it out. */
async function winBy(game: EmeraldBattle, page: Page, menu: number): Promise<void> {
  await game.menu(menu)
  await game.press(moveKeys(0, false))
  expect(await game.serve('p1', await game.sent())).toBe(true)
  await game.serve('p2', 'move 1')
  await expect(page.locator('#link')).not.toHaveText(SAID.won('Alice'))
  await expect.poll(async () => (await game.look()).progress.phase).toBe('playing')
  await expect
    .poll(async () => (await game.look()).status?.finished, { timeout: 180_000 })
    .toBe(true)
  await expect(page.locator('#link')).toHaveText(SAID.won('Alice'))
  expect((await game.look()).progress).toEqual({ phase: 'ended' })
  await expect(page.locator('#join')).toBeEnabled()
}

// Scene: Alice joins and wins a short battle; the lines above the canvas fill and empty, and the
// canvas stays where it was. Her second battle on the same page follows. In it she opens the move
// description with L, picks in her Showdown tab, and one pick in the next menu goes out.
test('plays two battles on one page and keeps the canvas in place', async ({ browser }) => {
  test.skip(missingForModule().length > 0, 'no dump or build outputs')
  test.setTimeout(30 * 60_000)
  const first = battle(['Gengar'])
  const { page, battle: one } = await opened(browser, first, 'none')
  const screen = page.locator('#screen')
  const places = [await top(screen)]
  await page.locator('#join').click()
  await page.locator('#dump').focus()
  await page.locator('#dump').setInputFiles(DUMP)
  await expect(page.locator('#status')).toBeVisible()
  places.push(await top(screen))
  await winBy(one, page, 1)
  places.push(await top(screen))
  await one.shot('l1-result')

  const second = battle(['Snorlax', 'Gengar'])
  const two = await one.next(second)
  await page.locator('#join').click()
  await expect(page.locator('#link')).not.toHaveText(SAID.won('Alice'))
  // Menu 1 of the new run, then the foe's switch.
  await two.menu(1)
  await two.press(moveKeys(0, false))
  expect(await two.serve('p1', await two.sent())).toBe(true)
  await two.serve('p2', 'move 1')
  await two.serve('p2', 'switch 2')

  // Menu 2: the move menu, then L shows the description.
  await two.menu(2)
  const toMoves = moveKeys(0, false).keys.slice(0, 3)
  await two.press({ keys: toMoves, want: moveKeys(0, false).want })
  const without = await openWindow(page)
  await two.press(
    { keys: [{ key: 'L', gap: 60, shot: 'l2-description' }], want: moveKeys(0, false).want },
    'l2',
  )
  await two.shot('l2-description-open')
  // The description's window covers the battle scene at the top left of the screen.
  expect((await openWindow(page)).equals(without)).toBe(false)
  const before = (await two.look()).choices
  expect(await two.serve('p1', await two.chooseThere('move 2'))).toBe(true)
  await two.serve('p2', 'move 1')

  // Menu 3: one A at the action menu and one in the move list pick, with no window left over.
  await two.menu(3)
  expect((await two.look()).choices).toEqual(before)
  await two.press({ keys: toMoves.slice(0, 3), want: moveKeys(0, false).want })
  await two.press({ keys: [{ key: 'A', gap: 30 }], want: moveKeys(0, false).want })
  const choice = await two.sent()
  expect(choice).toMatch(/^move [12]\|/)
  await two.shot('l3-picked')
  expect(await two.serve('p1', choice)).toBe(true)
  await two.serve('p2', 'move 1')
  if (second.winner === undefined) await winBy(two, page, 4)
  else {
    await expect
      .poll(async () => (await two.look()).status?.finished, { timeout: 180_000 })
      .toBe(true)
    await expect(page.locator('#link')).toHaveText(SAID.won('Alice'))
  }
  places.push(await top(screen))
  expect(new Set(places).size).toBe(1)
})
