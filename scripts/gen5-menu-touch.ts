// Touch in the menu spike (#175): the buttons of the player's menus on Black 2's touch screen, as
// fractions of the lower screen read off our own frames of the battle (no number of pokebw2), the
// taps that lead to a pick, and a tap on the page's canvas. The core draws both screens one above
// the other at their aspect, so the lower screen is the lower half of the picture inside the
// canvas. Thrown away with gen5-menu.ts, or kept by #177's word.
import type { Page } from '@playwright/test'

import type { Menu } from '../src/gen5/menu.ts'

/** A button by its name and its middle, in fractions of the lower screen's width and height. */
export interface Tap {
  readonly name: string
  readonly x: number
  readonly y: number
}

const FIGHT: Tap = { name: 'FIGHT', x: 0.5, y: 0.5 }
/** POKéMON's upper part: the run's viewport ends above the button's middle. */
const POKEMON: Tap = { name: 'POKEMON', x: 0.86, y: 0.8 }
/** The middle of POKéMON, below the run's viewport, where the first whole run's tap did nothing. */
export const POKEMON_MIDDLE: Tap = { name: 'POKEMON middle', x: 0.86, y: 0.85 }
/** The big middle button of a party Pokémon's own page. */
const SHIFT: Tap = { name: 'SHIFT', x: 0.5, y: 0.5 }

/** The columns and rows of the moves' buttons and of the party list, two columns each. */
const GRIDS = {
  move: { xs: [0.25, 0.74], ys: [0.28, 0.56] },
  slot: { xs: [0.25, 0.74], ys: [0.11, 0.36, 0.61] },
} as const

/** The button at `place` of a grid, counted along each row first, named from 1. */
function gridTap(grid: keyof typeof GRIDS, place: number): Tap {
  const { xs, ys } = GRIDS[grid]
  const x = xs[place % 2]
  const y = ys[Math.floor(place / 2)]
  if (x === undefined || y === undefined)
    throw new Error(`no ${grid} button at place ${String(place)}`)
  return { name: `${grid}${String(place + 1)}`, x, y }
}

/** The taps that lead to a move at its place, or to a switch to a party slot in the order of now:
 * a turn's menu needs FIGHT or POKéMON first, the forced lists open on the party. */
export function tapsOf(menu: Menu, pick: { kind: 'move' | 'switch'; place: number }): Tap[] {
  if (pick.kind === 'move') return [FIGHT, gridTap('move', pick.place)]
  return [...(menu === 'turn' ? [POKEMON] : []), gridTap('slot', pick.place), SHIFT]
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

/** The core's option that sets touch by the page's absolute mouse point instead of its moves. */
export const TOUCH_MODES = ['Mouse', 'Touch'] as const

/** Reloads the page with the core's touch mode `mode` in the options the page hands EmulatorJS,
 * and without the canvas's pointer lock: EmulatorJS locks the pointer on a click, and RetroArch
 * then moves the pointer by the mouse's moves instead of taking its point. */
export async function withTouchMode(page: Page, mode: (typeof TOUCH_MODES)[number]): Promise<void> {
  await page.addInitScript((value) => {
    let options: Record<string, string> | undefined
    Object.defineProperty(globalThis, 'EJS_defaultOptions', {
      configurable: true,
      get: () => options,
      set: (given: Record<string, string>) => {
        options = { ...given, melonds_touch_mode: value }
      },
    })
    const canvas = (globalThis as unknown as { HTMLCanvasElement: { prototype: object } })
      .HTMLCanvasElement.prototype
    Object.defineProperty(canvas, 'requestPointerLock', { value: undefined })
  }, mode)
  await page.reload()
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
