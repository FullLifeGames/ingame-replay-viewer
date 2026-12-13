// The player's inputs in Black 2's battle menus for the live run (#177), taken over from the menu
// spike (#175): the keys that lead to a pick, one at a time, and the taps on the touch screen. The
// tap points are fractions of the lower screen read off our own frames of the battle, with no
// number of pokebw2. The core draws both screens one above the other at their aspect, so the lower
// screen is the lower half of the picture inside the canvas. scripts/gen5-live.ts presses them.
import type { Page } from '@playwright/test'

import type { Button } from '../src/gen5/macro.ts'
import type { Menu } from '../src/gen5/menu.ts'

/** A pick in the game's menus: a move by its place in the front's own list, or a party slot in
 * the order of now, both counted from 0. */
export interface GamePick {
  readonly kind: 'move' | 'switch'
  readonly place: number
}

/** The keys from place 0 of a grid of two columns, as the moves and the party stand. */
export const gridKeys = (place: number): Button[] => [
  ...Array.from({ length: Math.floor(place / 2) }, () => 'Down' as const),
  ...(place % 2 === 1 ? (['Right'] as const) : []),
]

/** The keys that lead to `pick` in `menu`, one at a time: X wakes the cursor and does nothing
 * else, Up and Left lead to a screen's first button, and a party Pokémon's own page stands on
 * the switch. The party lists after a faint and in the middle of a turn open on the party. */
export function keysOf(menu: Menu, { kind, place }: GamePick): Button[] {
  if (kind === 'move') return ['X', 'Up', 'A', 'X', 'Up', 'Left', ...gridKeys(place), 'A']
  const list: Button[] = [...gridKeys(place), 'A', 'A']
  return menu === 'turn' ? ['X', 'Up', 'Right', 'A', ...list] : list
}

/** The keys back to a turn's first screen before the keys once more, when an input led
 * nowhere. */
export const BACK_KEYS: readonly Button[] = ['B', 'B', 'B']

/** A button by its name and its middle, in fractions of the lower screen's width and height. */
export interface Tap {
  readonly name: string
  readonly x: number
  readonly y: number
}

const FIGHT: Tap = { name: 'FIGHT', x: 0.5, y: 0.5 }
/** POKéMON's upper part: the run's viewport ends above the button's middle. */
export const POKEMON: Tap = { name: 'POKEMON', x: 0.86, y: 0.8 }
/** The big middle button of a party Pokémon's own page. */
export const SHIFT: Tap = { name: 'SHIFT', x: 0.5, y: 0.5 }

/** The columns and rows of the moves' buttons and of the party list, two columns each. */
const GRIDS = {
  move: { xs: [0.25, 0.74], ys: [0.28, 0.56] },
  slot: { xs: [0.25, 0.74], ys: [0.11, 0.36, 0.61] },
} as const

/** The button at `place` of a grid, counted along each row first, named from 1. */
export function gridTap(grid: keyof typeof GRIDS, place: number): Tap {
  const { xs, ys } = GRIDS[grid]
  const x = xs[place % 2]
  const y = ys[Math.floor(place / 2)]
  if (x === undefined || y === undefined)
    throw new Error(`no ${grid} button at place ${String(place)}`)
  return { name: `${grid}${String(place + 1)}`, x, y }
}

/** The taps that lead to `pick`: a turn's menu needs FIGHT or POKéMON first, the forced lists open
 * on the party. */
export function tapsOf(menu: Menu, { kind, place }: GamePick): Tap[] {
  if (kind === 'move') return [FIGHT, gridTap('move', place)]
  return [...(menu === 'turn' ? [POKEMON] : []), gridTap('slot', place), SHIFT]
}

/** The width over the height of both screens one above the other. */
const PICTURE_ASPECT = 256 / 384

/** The page's point of `tap`: the picture sits in the middle of the canvas at its aspect. */
export async function pointOf(page: Page, { x, y }: Tap): Promise<{ x: number; y: number }> {
  const box = await page.locator('#game canvas').first().boundingBox()
  if (box === null) throw new Error('the page shows no canvas to tap')
  const width = Math.min(box.width, box.height * PICTURE_ASPECT)
  const height = width / PICTURE_ASPECT
  const left = box.x + (box.width - width) / 2
  const top = box.y + (box.height - height) / 2 + height / 2
  return { x: left + x * width, y: top + (y * height) / 2 }
}

/** Moves the mouse to `tap` and gives the element there, as `tag.class`. */
export async function hitAt(page: Page, tap: Tap): Promise<string> {
  const at = await pointOf(page, tap)
  await page.mouse.move(at.x, at.y)
  return page.evaluate(
    ([x, y]) => {
      const found = (
        globalThis as unknown as {
          document: {
            elementFromPoint: (
              x: number,
              y: number,
            ) => { tagName: string; className: string } | null
          }
        }
      ).document.elementFromPoint(x, y)
      return found === null ? 'nothing' : `${found.tagName.toLowerCase()}.${found.className}`
    },
    [at.x, at.y] as const,
  )
}
