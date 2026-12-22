// The near player's pick in a double, in the practice run (#199): the presses of both Pokémon's
// menus by keys or by touch, a frame at each screen they open in the first menus and at each party
// list, and the keys that go back and press them once more when the first input led nowhere.
// gen5-live-practice-steps.ts calls it where a single presses one pick.
import { DOUBLE_BACK_KEYS, PAGE_BACK_KEYS } from '../src/gen5/live-grid.ts'
import type { Menu } from '../src/gen5/menu.ts'
import {
  type DoubleGame,
  doubleKeys,
  doubleScreens,
  eachScreen,
  type Screen,
  TOUCH_EVERY,
  keysLine,
} from './gen5-live-double.ts'
import { type Input, pressKeys, tapPick, waitFrames } from './gen5-live-controls.ts'
import { shot } from './gen5-live-page.ts'
import type { OpenMenu, PracticeCtx } from './gen5-live-practice-steps.ts'
import { pageTouch, pressLine } from './gen5-live-practice-touch.ts'

/** Frames the game takes to draw the screen a last key or tap opened, beyond the key's own wait. */
const OPENED_FRAMES = 120
/** The menus whose screens get a frame each, besides every party list. */
const FRAMED_MENUS = 3

/** Whether a double's pick goes by touch: one time in three, and the pick the context asks touch
 * for. */
const byTouch = (ctx: PracticeCtx) => ctx.touch === true || ctx.menus % TOUCH_EVERY === 0

/** Presses `game` in the open menu; gives what was pressed, the taps with what the canvas got. */
export async function doubleIn(
  ctx: PracticeCtx,
  open: OpenMenu,
  game: DoubleGame,
  by: boolean = byTouch(ctx),
): Promise<Input> {
  const touch = by
  ctx.touch = false
  const screens = doubleScreens(open.menu, game)
  const framed = ctx.menus <= FRAMED_MENUS || open.menu !== 'turn'
  const hits: string[] = []
  const before = await pageTouch(ctx.p)
  let covered: string | undefined
  let tapped = 0
  const press = async (screen: Screen) => {
    if (touch || screen.by === 'taps') {
      ctx.taps += screen.taps.length
      tapped += screen.taps.length
      const got = await tapPick(ctx.p, screen.taps)
      hits.push(...got.hits)
      covered = got.covered
    } else {
      ctx.keys += screen.keys.length
      await pressKeys(ctx.p, screen.keys)
    }
    return covered === undefined
  }
  const opened = async ({ opens }: Screen, at: number) => {
    await waitFrames(ctx.p, OPENED_FRAMES)
    if (framed) await shot(ctx.p, ctx.frames, `${open.name}-${opens}${String(at + 1)}`)
  }
  await eachScreen(screens, press, opened)
  const line = tapped > 0 ? [pressLine(before, await pageTouch(ctx.p), tapped)] : []
  if (!touch) return { by: [keysLine(open.menu, game), ...hits, ...line].join('; '), covered }
  return { by: [`taps ${hits.join(', ')}`, ...line].join('; '), covered }
}

/** The way back from the deepest page of `menu`, and the keys of the pick once more. */
export const doubleRetry = (menu: Menu, game: DoubleGame) => ({
  back: menu === 'turn' ? DOUBLE_BACK_KEYS : PAGE_BACK_KEYS,
  keys: doubleKeys(menu, game),
})
