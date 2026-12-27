// The scenes of the run in Showdown's battle room (#247), one per menu of a turn
// (gen5-room-plan.ts): a move by taps, a pick on Showdown that a switch by taps replaces, a move by
// the keys, a pick on Showdown that stands, and a Cancel on Showdown after the game's own pick. After
// Red's pick Blue clicks one, and the pick is read in the battle's log in Blue's window
// (live-room-log.ts). A scene gives whether the log could show its pick, and what is left to look at
// once the turn played.
import { SHOWDOWN_BUTTONS } from '../e2e/live-room-windows.ts'
import { livePage } from './gen5-live-page.ts'
import { pause } from './gen5-live-waits.ts'
import { type OpenMenu, pickIn } from './gen5-live-practice-steps.ts'
import { waitFrames } from './gen5-live-controls.ts'
import { nextMenu, type RoomBattle, seconds } from './gen5-room-battle.ts'
import { lastSent, lineAbove, waitFor } from './live-room-game.ts'
import { type Made, madeOf, saidOf, shownIn, type Shown, standing } from './live-room-log.ts'
import { bothPlan, type RoomScene } from './gen5-room-plan.ts'
import type { Option } from './gen5-room-picks.ts'
import type { RoomCheck } from './gen5-room-report.ts'
import { stress, toGame, toShowdown } from './gen5-room-stress.ts'
import { blueMoves, playTurn, THINK_MS } from './gen5-room-turn.ts'

const LINE_MS = 30_000
const LOG_MS = 90_000
const CLICK_MS = 90_000
/** Frames of the turn before the run changes the window. */
const INTO_TURN = 120

/** How a scene ended. */
interface Played {
  /** The server's log could show the pick. */
  readonly shown: boolean
  /** Looked at once the next menu stands. */
  readonly after?: () => Promise<void>
}

type Scene = (battle: RoomBattle, open: OpenMenu) => Promise<Played>

/** A pick of `kind` at the menu, another than `not`. */
export function pickOf(
  { run }: RoomBattle,
  open: OpenMenu,
  kind: Made['kind'],
  not?: string,
): Option {
  const option = run.module.pickFor(open.request, kind, run.prng, not)
  if (option === undefined) throw new Error(`${open.name}: the request takes no ${kind}`)
  return option
}

/** Picks `option` in the game, by taps or by the keys. */
export async function inGame({ ctx }: RoomBattle, open: OpenMenu, option: Option, touch: boolean) {
  ctx.touch = touch
  await pickIn(ctx, open, option)
  ctx.touch = undefined
}

/** Clicks Showdown's own button at `selector`, then goes back to the game. */
async function onShowdown(battle: RoomBattle, selector: string, picture: string): Promise<void> {
  await toShowdown(battle)
  await battle.run.red.locator(selector).first().click({ timeout: CLICK_MS })
  await battle.run.shots.red(picture)
  await toGame(battle)
}

/** The line above the game once it reads `line`, or as it stands after LINE_MS. */
export async function lineOf({ game }: RoomBattle, line: string): Promise<string> {
  await waitFor('the line', async () => (await lineAbove(game)) === line, LINE_MS).catch(
    () => undefined,
  )
  return lineAbove(game)
}

export const sideOf = (open: OpenMenu): string => {
  const side = open.request.side?.id
  if (side === undefined) throw new Error(`${open.name}: the request names no side`)
  return side
}

/** What Blue's log shows of Red's pick in `turn`, once it does. */
export async function shownOf(battle: RoomBattle, open: OpenMenu, turn: number): Promise<Shown> {
  const { friend } = battle
  return waitFor(
    `Red's pick of turn ${String(turn)} in the server's log`,
    async () => {
      await friend.sendIn()
      return shownIn(await friend.log(), turn, sideOf(open))
    },
    LOG_MS,
  )
}

/** Blue's pick, and what Blue's log then shows of Red's in this turn. */
async function shownAfterBlue(battle: RoomBattle, open: OpenMenu): Promise<Shown> {
  const turn = battle.ctx.battle?.turn() ?? 0
  await blueMoves(battle)
  return shownOf(battle, open, turn)
}

/** Checks `made` against the log under each of `names`; false when no line can show it. */
export function checkPick(
  { run }: RoomBattle,
  names: readonly RoomCheck[],
  made: Made,
  shown: Shown,
): boolean {
  const verdict = standing(made, shown)
  const saw = `picked ${saidOf(made)}, the log shows ${saidOf(shown)}`
  if (verdict === 'unseen') run.report.note(`no line for ${names.join(', ') || 'a turn'}: ${saw}`)
  else if (names.length === 0 && verdict === 'other') run.report.misses.push(saw)
  for (const name of verdict === 'unseen' ? [] : names)
    run.report.check(name, verdict === 'as made', saw)
  return verdict !== 'unseen'
}

/** The window and the views change while the turn plays; then the taps of the next menu tell. */
async function stressTurn(battle: RoomBattle): Promise<() => Promise<void>> {
  const { game, run } = battle
  const playing = async () => (await livePage(game).progress())?.phase === 'playing'
  await waitFor('the turn in the game', playing)
  await waitFrames(game, INTO_TURN)
  await run.shots.red('turn-plays')
  const faults = await stress(battle, 'turn')
  if (!(await playing())) run.report.note('the turn was over before the last change of the window')
  return () => {
    const saw = faults.join('; ') || 'the same page, at the next menu'
    run.report.check('stressTurn', faults.length === 0, saw)
    return Promise.resolve()
  }
}

const tap: Scene = async (battle, open) => {
  const { run } = battle
  const faults = await stress(battle, 'menu')
  const option = pickOf(battle, open, 'move')
  await inGame(battle, open, option, true)
  run.report.check(
    'stressMenu',
    faults.length === 0,
    faults.join('; ') || 'the taps landed after it',
  )
  await run.shots.red('picked-by-taps')
  const shown = await shownAfterBlue(battle, open)
  const after = await stressTurn(battle)
  return {
    shown: checkPick(battle, ['tapMove'], madeOf(open.request, option.choice), shown),
    after,
  }
}

/** Red's pick among Showdown's own moves, with the line it brings above the game. */
async function ownPick(battle: RoomBattle, open: OpenMenu, picture: string): Promise<Option> {
  const { run } = battle
  const own = pickOf(battle, open, 'move')
  const place = Number(own.choice.split(' ')[1])
  const button = SHOWDOWN_BUTTONS[run.options.client].move(place)
  await onShowdown(battle, button, `${picture}-on-showdown`)
  const line = await lineOf(battle, run.module.ROOM_SAID.own)
  run.report.check('ownLine', line === run.module.ROOM_SAID.own, `the line reads "${line}"`)
  await run.shots.red(`${picture}-line`)
  return own
}

const replaced: Scene = async (battle, open) => {
  const { run } = battle
  const own = await ownPick(battle, open, 'replaced')
  const option = pickOf(battle, open, 'switch')
  await inGame(battle, open, option, true)
  const line = await lineOf(battle, run.module.ROOM_SAID.sent)
  if (line !== run.module.ROOM_SAID.sent)
    run.report.check('ownReplaced', false, `after the game's pick the line reads "${line}"`)
  await run.shots.red('replaced-sent')
  const shown = await shownAfterBlue(battle, open)
  const made = madeOf(open.request, option.choice)
  run.report.note(
    `${saidOf(madeOf(open.request, own.choice))} on Showdown, then ${saidOf(made)} in the game`,
  )
  return { shown: checkPick(battle, ['tapSwitch', 'ownReplaced'], made, shown) }
}

const keys: Scene = async (battle, open) => {
  const option = pickOf(battle, open, 'move')
  await inGame(battle, open, option, false)
  const shown = await shownAfterBlue(battle, open)
  return { shown: checkPick(battle, ['keyMove'], madeOf(open.request, option.choice), shown) }
}

const own: Scene = async (battle, open) => {
  const { game, run } = battle
  const picks = async () => (await livePage(game).choices()).length
  const [count, sent] = [await picks(), await lastSent(game)]
  const option = await ownPick(battle, open, 'own')
  // The first menu is still open, so turn 1 closes it as the turn arrives (#262).
  const turn = await playTurn(battle, open)
  const shown = await shownOf(battle, open, turn)
  const seenPick = checkPick(battle, ['ownStands'], madeOf(open.request, option.choice), shown)
  const after = async () => {
    const more = (await picks()) - count
    const none = more === 0 && (await lastSent(game)) === sent
    if (seenPick || !none)
      run.report.check('ownStands', none, `the game handed out ${String(more)} picks in that turn`)
  }
  return { shown: seenPick, after }
}

/** For the record: what the room says after a Cancel on Showdown, and what the player can do. */
const cancel: Scene = async (battle, open) => {
  const { game, run } = battle
  const { report } = run
  const say = async (when: string) => {
    const phase = (await livePage(game).progress())?.phase ?? 'none'
    report.note(`${when}: the line reads "${await lineAbove(game)}", the page's phase is ${phase}`)
  }
  const buttons = SHOWDOWN_BUTTONS[run.options.client]
  const option = pickOf(battle, open, 'move')
  await inGame(battle, open, option, true)
  await lineOf(battle, run.module.ROOM_SAID.sent)
  await say("after the game's own pick")
  await toShowdown(battle)
  await run.shots.red('cancel-showdown')
  const button = run.red.locator(buttons.cancel).first()
  if (await button.isVisible()) await button.click()
  else {
    report.note(
      "after the game's own pick Showdown shows its moves and no Cancel; the run sends /undo",
    )
    await run.red.evaluate(undoIn, battle.room)
  }
  await toGame(battle)
  await waitFrames(game, INTO_TURN)
  await say('after the Cancel')
  await run.shots.red('cancelled')
  const instead = pickOf(battle, open, 'move', option.choice)
  await onShowdown(battle, buttons.move(Number(instead.choice.split(' ')[1])), 'cancel-new-pick')
  await say('after a new pick on Showdown')
  const shown = await shownAfterBlue(battle, open)
  const [first, second] = [option, instead].map(({ choice }) =>
    saidOf(madeOf(open.request, choice)),
  )
  report.note(`${String(first)} cancelled, then ${String(second)}: the log shows ${saidOf(shown)}`)
  return { shown: true }
}

interface ClientSend {
  send(text: string, room: string): void
}

/** Runs in Showdown's page: Cancel's own command, through the client's own `send`. */
function undoIn(room: string): void {
  const { app, PS } = globalThis as unknown as { app?: ClientSend; PS?: ClientSend }
  ;(app ?? PS)?.send('/undo', room)
}

const more: Scene = async (battle, open) => {
  const option = pickOf(battle, open, 'move')
  await inGame(battle, open, option, true)
  const shown = await shownAfterBlue(battle, open)
  return { shown: checkPick(battle, [], madeOf(open.request, option.choice), shown) }
}

const SCENES: Record<RoomScene, Scene> = { tap, replaced, keys, own, cancel, more }

/** A menu that asks for a Pokémon, after a faint or in the middle of a turn: a seeded pick. */
async function sendIn(battle: RoomBattle, open: OpenMenu): Promise<void> {
  const { run, ctx } = battle
  await pickIn(ctx, open, run.module.practicePick(open.request, run.prng))
}

/** Plays the plan's scenes from the menu `first` on; gives the menu of a turn that is left open. */
export async function playScenes(battle: RoomBattle, first: OpenMenu): Promise<OpenMenu> {
  const { run } = battle
  const plan = bothPlan(run.options.turns)
  const times: string[] = []
  let after: Played['after']
  let open = first
  // Turn 1's pick comes late enough to time the turn from the second pick (D13).
  await pause(THINK_MS)
  for (;;) {
    if (open.menu === 'turn') {
      await after?.()
      const canSwitch = run.module.pickFor(open.request, 'switch', run.prng) !== undefined
      const scene = plan.next(canSwitch)
      if (scene === undefined) break
      const played = await SCENES[scene](battle, open)
      plan.played(scene, played.shown)
      after = played.after
    } else await sendIn(battle, open)
    open = await nextMenu(battle, open)
    if (open.menu === 'turn') times.push(seconds(battle.turn.from))
  }
  run.report.check('turns', true, `from Blue's pick to the next turn's menu: ${times.join(', ')}`)
  return open
}
