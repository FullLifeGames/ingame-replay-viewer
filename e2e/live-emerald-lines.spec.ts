// The Emerald live page's loose ends (#194) in Chromium: the canvas keeps its place while the two
// lines above it fill, the result waits for the game's last turn, a second battle plays on the same
// page, and the L key shows what a move does and gives way to a pick made in the Showdown tab. Under
// the keys stands what the battle does not show, which grows with each part (#231). The
// frames of LIVE_EMERALD_FRAMES stay out of the tracked tree (ADR 0002).
import { expect, type Locator, type Page, test } from '@playwright/test'

import { Gen9Game, setOf } from '../src/gen3/live-sim-testing.ts'
import { SAID } from '../src/web/practice/live-said.ts'
import { moveKeys } from '../scripts/wasm-run-choose-keys.ts'
import { type EmeraldBattle } from './live-emerald-battle.ts'
import { listAfterEnd, listAnew, listGrows } from './live-emerald-list.ts'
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

/** The game pixels where the move description's window has its text, as RGBA bytes. The window
 * covers x 4 to 161 and y 48 to 108 of the screen; the part left of the health box is read. */
const interior = (page: Page): Promise<number[]> =>
  page.evaluate(() => {
    const { document } = globalThis as unknown as {
      document: {
        getElementById(id: string): {
          getContext(kind: '2d'): { getImageData(...area: number[]): { data: number[] } } | null
        }
      }
    }
    const context = document.getElementById('screen').getContext('2d')
    return [...(context?.getImageData(8, 52, 112, 52).data ?? [])]
  })

/** The share of pixels that differ between two readings. */
function changed(before: number[], after: number[]): number {
  let pixels = 0
  for (let at = 0; at < before.length; at += 4) {
    if ([0, 1, 2].some((channel) => before[at + channel] !== after[at + channel])) pixels += 1
  }
  return pixels / (before.length / 4)
}

/** The canvas's place in the document: the list's clicks scroll the page, which moves the canvas
 * in the window alone. */
const top = (screen: Locator): Promise<number> =>
  screen.evaluate((canvas) => {
    const at = canvas as unknown as { getBoundingClientRect(): { y: number } }
    return at.getBoundingClientRect().y + (globalThis as unknown as { scrollY: number }).scrollY
  })

/** L at the move menu opens the description's window. The share of changed pixels, in the window's
 * interior, is large with the window and small while the game idles (the player's Pokémon and its
 * health box move as it waits for a pick); both shares go to the output. */
async function described(two: EmeraldBattle, page: Page): Promise<void> {
  const want = moveKeys(0, false).want
  const without = await interior(page)
  await two.play(40)
  const idle = changed(without, await interior(page))
  await two.press({ keys: [{ key: 'L', gap: 60, shot: 'l2-description' }], want }, 'l2')
  await two.shot('l2-description-open')
  const withWindow = changed(without, await interior(page))
  process.stdout.write(
    `description window: ${withWindow.toFixed(3)} of the pixels changed; idle: ${idle.toFixed(3)}\n`,
  )
  expect(withWindow).toBeGreaterThan(0.5)
  expect(idle).toBeLessThan(0.2)
}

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
// canvas stays where it was. The list under the keys holds what the battle did not show, and stays
// after its end. Her second battle on the same page starts the list anew. In it she opens the list's
// closed part, which stays open while the list grows, opens the move description with L, picks in
// her Showdown tab, and one pick in the next menu goes out.
test('plays two battles on one page and keeps the canvas in place', async ({ browser }) => {
  test.skip(missingForModule().length > 0, 'no dump or build outputs')
  test.setTimeout(30 * 60_000)
  const first = battle(['Gengar'])
  const { page, battle: one } = await opened(browser, first, 'none')
  const screen = page.locator('#screen')
  const places = [await top(screen)]
  await expect(page.locator('#not-shown')).toHaveText('Not shown in the game (0)')
  await page.locator('#join').click()
  await page.locator('#dump').focus()
  await page.locator('#dump').setInputFiles(DUMP)
  await expect(page.locator('#status')).toBeVisible()
  places.push(await top(screen))
  await winBy(one, page, 1)
  places.push(await top(screen))
  await one.shot('l1-result')
  const ended = await listAfterEnd(page)

  const second = battle(['Snorlax', 'Gengar'])
  const two = await one.next(second)
  await page.locator('#join').click()
  await expect(page.locator('#link')).not.toHaveText(SAID.won('Alice'))
  // Menu 1 of the new run, then the foe's switch.
  await two.menu(1)
  const anew = await listAnew(page, ended)
  await two.press(moveKeys(0, false))
  expect(await two.serve('p1', await two.sent())).toBe(true)
  await two.serve('p2', 'move 1')
  await two.serve('p2', 'switch 2')

  // Menu 2: the move menu, then L shows the description.
  await two.menu(2)
  await listGrows(page, anew)
  const toMoves = moveKeys(0, false).keys.slice(0, 3)
  await two.press({ keys: toMoves, want: moveKeys(0, false).want })
  await described(two, page)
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
