// One act of the live double run's player at a time (#199): the wait for the page's menu, the
// parties read there, the pick for both Pokémon by keys or by touch with a frame at each screen
// it opens, the choice the page hands out compared with the act's, and the frames of a turn that
// brings Zoroark's disguise or its end. The Showdown tab's choice while the menu stands open is
// the single run's (gen5-live-steps.ts). scripts/gen5-live.ts plays them.
import { DOUBLE_BACK_KEYS, PAGE_BACK_KEYS } from '../src/gen5/live-grid.ts'
import type { DoubleAct } from './gen5-live-double-acts.ts'
import {
  doubleScreens,
  eachScreen,
  keysLine,
  type Screen,
  TOUCH_EVERY,
} from './gen5-live-double.ts'
import { shot, livePage, SCREEN_FRAMES, KEY_FRAMES } from './gen5-live-page.ts'
import {
  coveredMiss,
  type Input,
  pressKeys,
  recoverControls,
  tapPick,
  waitFrames,
} from './gen5-live-controls.ts'
import {
  type BaseCtx,
  checkParties,
  closeAct,
  compared,
  feed,
  met,
  waitMenu,
} from './gen5-live-steps.ts'
import { choiceAfter, miss } from './gen5-live-waits.ts'
import { log } from './gen5-page.ts'

/** A pick for both Pokémon as this run and the targets' run (#230) make one. */
type PickAct = Pick<Extract<DoubleAct, { kind: 'pick' }>, 'menu' | 'option'> & {
  readonly scenes: readonly string[]
}

/** Frames the game takes to draw the screen a last key or tap opened, beyond the key's own wait. */
const OPENED_FRAMES = SCREEN_FRAMES - KEY_FRAMES
/** Frames of a turn that shows the disguise or its end: one this often, until the next menu opens,
 * at most this many, so the send-in, the gauge with the disguise's name and the break are on
 * frames. */
const SCENE_SHOTS = 24
const SCENE_EVERY = 120

/** Whether a pick goes by touch: one time in three (`TOUCH_EVERY`, which the dry mode counts). */
const doubleByTouch = (ctx: BaseCtx) => ctx.menus % TOUCH_EVERY === 0

/** Presses one screen by keys or by touch; gives the element in the way when a tap was covered,
 * which ends the pick. A tap adds its line to `hits`: what it met, and a bar it closed. */
async function press(
  ctx: BaseCtx,
  screen: Screen,
  touch: boolean,
  hits: string[],
): Promise<string | undefined> {
  if (touch || screen.by === 'taps') {
    ctx.taps += screen.taps.length
    const tapped = await tapPick(ctx.page, screen.taps)
    hits.push(...tapped.hits)
    return tapped.covered
  }
  ctx.keys += screen.keys.length
  await pressKeys(ctx.page, screen.keys)
  return undefined
}

/** Presses the pick's screens one after the other, with a frame of each screen that opened. */
async function input(
  ctx: BaseCtx,
  act: PickAct,
  name: string,
  touch = doubleByTouch(ctx),
): Promise<Input> {
  const screens = doubleScreens(act.menu, act.option.game)
  const opened = async ({ opens }: Screen, at: number) => {
    await waitFrames(ctx.page, OPENED_FRAMES)
    await shot(ctx.page, ctx.frames, `${name}-${opens}${String(at + 1)}`)
  }
  const hits: string[] = []
  let covered: string | undefined
  const pressed = async (screen: Screen) => {
    covered = await press(ctx, screen, touch, hits)
    return covered === undefined
  }
  await eachScreen(screens, pressed, opened)
  if (touch) return { by: `taps ${hits.join(', ')}`, covered }
  return { by: [keysLine(act.menu, act.option.game), ...hits].join('; '), covered }
}

/** A pick for both Pokémon: its choice goes to the simulator. The keys once more after the way
 * back when the first input led nowhere, which counts as a miss. */
export async function pickAct(ctx: BaseCtx, act: PickAct, name: string): Promise<void> {
  const count = (await livePage(ctx.page).choices()).length
  const first = await input(ctx, act, name)
  log(`${name}: ${first.by}`)
  let got = first.covered === undefined ? await choiceAfter(ctx.page, count) : undefined
  if (got === undefined) {
    const why =
      first.covered === undefined
        ? `${name}: no choice after the input; keys once more`
        : coveredMiss(name, first.covered)
    miss(ctx, why)
    await recoverControls(ctx.page, `${name}, keys once more`)
    await pressKeys(ctx.page, act.menu === 'turn' ? DOUBLE_BACK_KEYS : PAGE_BACK_KEYS)
    // Again by the other input: a party list always by taps (a key chain from an open page starts
    // from an unknown place), a turn's menu by taps after keys and by keys after taps.
    await input(ctx, act, `${name}-again`, act.menu !== 'turn' || !doubleByTouch(ctx))
    got = await choiceAfter(ctx.page, count)
  }
  if (compared(ctx, name, got, act.option.choice)) {
    for (const scene of act.scenes) met(ctx, scene)
  }
  ctx.run.send(act.option.choice)
}

/** Whether the page's menu for request `rqid` stands open, or the page has stopped or ended. */
async function turnOver(ctx: BaseCtx, rqid: number | undefined): Promise<boolean> {
  const now = await livePage(ctx.page).progress()
  if (now?.phase === 'stopped' || now?.phase === 'ended') return true
  return now?.phase === 'menu' && now.rqid === rqid
}

/** Frames while the turn's blocks play, when a scene of the log is in them (the near Zoroark's
 * disguise or its end, the swap): from the act on until the next menu opens. */
async function sceneShots(ctx: BaseCtx, name: string, scene: string): Promise<void> {
  const next = ctx.run.game.live.p1.request?.rqid
  for (let i = 1; i <= SCENE_SHOTS; i += 1) {
    await waitFrames(ctx.page, SCENE_EVERY)
    await shot(ctx.page, ctx.frames, `${scene}-${name}-${String(i)}`)
    if (await turnOver(ctx, next)) break
  }
}

/** The scenes the log held before and after the act. */
const shownOf = (ctx: BaseCtx) => new Set(ctx.run.shown())

/** Plays `act`: the menu, the parties, its frames, then the act. */
export async function playDouble(ctx: BaseCtx, act: DoubleAct): Promise<void> {
  const name = `t${String(ctx.run.turn())}-${act.kind}${act.kind === 'pick' ? `-${act.menu}` : ''}`
  await feed(ctx)
  if (!(await waitMenu(ctx, ctx.run.game.live.p1.request?.rqid)))
    throw new Error(`${name}: no menu`)
  await checkParties(ctx, name)
  const before = shownOf(ctx)
  if (act.kind === 'close') await closeAct(ctx, act, name)
  else await pickAct(ctx, act, name)
  await feed(ctx)
  ctx.run.endScenes(ctx.numbers)
  for (const scene of ctx.run.shown()) {
    if (!before.has(scene)) await sceneShots(ctx, name, scene)
  }
}
