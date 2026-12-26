// The scenes of the run in Showdown's battle room with Black 2's top screen alone (#257), one per
// menu of a turn (gen5-room-plan.ts): a move on Showdown's button, keys and a tap that the shut
// menu takes none of, a Cancel, full screen with a change to both screens and back around a pick
// by taps, and a switch. A Pokémon that the game asks for is sent in on Showdown. Plain turns
// follow until one was asked for. A double's turns pick both places on Showdown
// (gen5-room-top-double.ts). Each pick is read in the battle's log in Blue's window, and both
// parties in main RAM at each menu.
import { SHOWDOWN_BUTTONS } from '../e2e/live-room-windows.ts'
import { DOUBLES_FORMAT } from '../src/web/practice/live-names.ts'
import { livePage } from './gen5-live-page.ts'
import type { OpenMenu } from './gen5-live-practice-steps.ts'
import { waitFrames } from './gen5-live-controls.ts'
import { pause } from './gen5-live-waits.ts'
import { nextMenu, type RoomBattle, seconds } from './gen5-room-battle.ts'
import { TOP_SCENES, type TopScene, topPlan } from './gen5-room-plan.ts'
import { blueMoves, checkPick, inGame, pickOf, shownOf, sideOf } from './gen5-room-scenes.ts'
import { doubleTurn, sendBoth } from './gen5-room-top-double.ts'
import {
  buttonOf,
  checkLine,
  checkWhere,
  clickShowdown,
  judged,
  pickOnShowdown,
  picksOf,
} from './gen5-room-top-picks.ts'
import { fullScreen, setView, tour, type View, viewFault } from './gen5-room-views.ts'
import { waitFor } from './live-room-game.ts'
import { madeOf, saidOf, shownIn, standing } from './live-room-log.ts'

/** How long after the first menu turn 1's pick waits (D13). */
const THINK_MS = 15_000
/** The turns the run plays at most while it waits for a Pokémon to send in. */
const MOST_TURNS = 8
/** Frames of the turn before the run changes the view. */
const INTO_TURN = 60
const LOG_MS = 90_000
const SETTLE_MS = 2_000

/** A scene: whether the server's log could show its pick. */
type Scene = (battle: RoomBattle, open: OpenMenu) => Promise<boolean>

const own: Scene = (battle, open) =>
  pickOnShowdown(battle, open, pickOf(battle, open, 'move'), 'topMove')

/** Keys and a tap into the frame at the menu, after the game's place asked for the keys, which a
 * shut one does not get. */
async function pressIntoFrame({ run, game }: RoomBattle): Promise<void> {
  await game.locator('#room-lines').click()
  const box = await game.locator('#game canvas').first().boundingBox()
  if (box === null) throw new Error('no picture to tap')
  await run.red.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await game.locator('#game').evaluate((place) => {
    ;(place as unknown as { focus(): void }).focus()
  })
  for (const key of ['x', 'ArrowRight', 'Enter']) await run.red.keyboard.press(key)
  await pause(SETTLE_MS)
}

const shut: Scene = async (battle, open) => {
  const { run, game } = battle
  const before = await picksOf(battle)
  await pressIntoFrame(battle)
  const now = await livePage(game).progress()
  const inert = await game.locator('#game').evaluate((place) => (place as { inert: boolean }).inert)
  const more = (await picksOf(battle)) - before
  const stands = now?.phase === 'menu' && now.rqid === open.rqid
  const saw = `${String(more)} picks, inert ${String(inert)}, the game at ${now?.phase ?? 'none'}`
  run.report.check('topShut', more === 0 && inert && stands, saw)
  return pickOnShowdown(battle, open, pickOf(battle, open, 'move'), 'topMove')
}

const cancel: Scene = async (battle, open) => {
  const { run } = battle
  const before = await picksOf(battle)
  const first = pickOf(battle, open, 'move')
  await clickShowdown(battle, buttonOf(battle, first.choice))
  await checkLine(battle, 'topCancel', run.module.ROOM_SAID.ownBelow)
  await clickShowdown(battle, SHOWDOWN_BUTTONS[run.options.client].cancel)
  await checkWhere(battle, 'topCancel', run.module.ROOM_SAID.turnBelow)
  await run.shots.red('cancelled')
  const option = pickOf(battle, open, 'move', first.choice)
  run.report.note(`${saidOf(madeOf(open.request, first.choice))} on Showdown, then cancelled`)
  await clickShowdown(battle, buttonOf(battle, option.choice))
  return judged(battle, open, { option, name: 'topCancel', before })
}

/** Changes the view and gives what is wrong there. */
async function goTo(battle: RoomBattle, view: View): Promise<string[]> {
  if (!(await setView(battle, view))) return [`no way to ${view}`]
  const fault = await viewFault(battle, view)
  return fault === undefined ? [] : [`${view}: ${fault}`]
}

/** To both screens and back while the turn plays. */
async function changeInTurn(battle: RoomBattle): Promise<string[]> {
  const { run, game } = battle
  const playing = async () => (await livePage(game).progress())?.phase === 'playing'
  await waitFor('the turn in the game', playing)
  await waitFrames(game, INTO_TURN)
  const faults: string[] = []
  for (const view of ['top', 'side', 'top'] as const) faults.push(...(await goTo(battle, view)))
  await run.shots.red('turn-plays')
  if (!(await playing())) run.report.note('the turn was over before the last change of the view')
  return faults
}

const turn: Scene = async (battle, open) => {
  const { run, ctx } = battle
  await fullScreen(battle)
  const faults: string[] = []
  for (const view of ['side', 'top', 'side'] as const) faults.push(...(await goTo(battle, view)))
  const before = await picksOf(battle)
  const option = pickOf(battle, open, 'move')
  await inGame(battle, open, option, true)
  await run.shots.red('picked-by-taps')
  const played = ctx.battle?.turn() ?? 0
  await blueMoves(battle)
  faults.push(...(await changeInTurn(battle)))
  const shown = await shownOf(battle, open, played)
  const seen = checkPick(battle, ['bothAndBack'], madeOf(open.request, option.choice), shown)
  const picks = (await picksOf(battle)) - before
  if (picks !== 1) faults.push(`${String(picks)} picks of the game`)
  const loads = run.loads() - battle.before.loads
  if (loads !== 1) faults.push(`the page loaded ${String(loads)} times`)
  run.report.check('bothAndBack', faults.length === 0, faults.join('; ') || 'the same page')
  return seen
}

/** The place of U-turn among the front's moves from 1, or none. */
function uTurnAt({ request }: OpenMenu): number | undefined {
  if (request.requestType !== 'move') return undefined
  const at = request.active[0]?.moves.findIndex(
    (move) => move.id === 'uturn' && !('disabled' in move && move.disabled),
  )
  return at === undefined || at < 0 ? undefined : at + 1
}

const swap: Scene = async (battle, open) => {
  const place = uTurnAt(open)
  const option =
    place === undefined
      ? pickOf(battle, open, 'switch')
      : { ...pickOf(battle, open, 'move'), choice: `move ${String(place)}` }
  return pickOnShowdown(battle, open, option, 'topSwitch')
}

const SCENES: Record<TopScene, Scene> = { own, shut, cancel, turn, swap, more: own }

/** Sends a Pokémon in on Showdown where the game asks for one, after a faint or in a turn. */
async function sendIn(battle: RoomBattle, open: OpenMenu): Promise<void> {
  const { run, friend } = battle
  const from = (await friend.log()).length
  const before = await picksOf(battle)
  const option = pickOf(battle, open, 'switch')
  await checkWhere(battle, 'topForced', run.module.ROOM_SAID.nextBelow)
  await run.shots.red(`${open.name}-asks`)
  await clickShowdown(battle, buttonOf(battle, option.choice))
  const shown = await waitFor(
    `${open.name}: the Pokémon sent in in the server's log`,
    async () => {
      await friend.sendIn()
      const lines = (await friend.log()).slice(from)
      return shownIn(['|turn|0', ...lines], 0, sideOf(open))
    },
    LOG_MS,
  )
  const made = madeOf(open.request, option.choice)
  const more = (await picksOf(battle)) - before
  const saw = `picked ${saidOf(made)}, the log shows ${saidOf(shown)}, ${String(more)} game picks`
  run.report.check('topForced', standing(made, shown) === 'as made' && more === 0, saw)
}

interface Played {
  turns: number
  /** The game asked for a Pokémon. */
  asked: boolean
}

/** The scene at a turn's menu, after the pictures and the wait before turn 1's pick; false where
 * none is left, which ends the run's battle. */
async function turnScene(
  battle: RoomBattle,
  open: OpenMenu,
  { plan, so, since }: { plan: ReturnType<typeof topPlan>; so: Played; since: number },
): Promise<boolean> {
  const { run } = battle
  if (so.turns < 2) await tour(battle, so.turns === 0 ? 'first-menu' : 'after-a-turn')
  if (so.turns === 0) await pause(Math.max(0, since + THINK_MS - Date.now()))
  const canSwitch = run.module.pickFor(open.request, 'switch', run.prng) !== undefined
  // The run that plays every scene goes on until the game asked for a Pokémon.
  const untilAsked = run.options.turns >= TOP_SCENES.length && !so.asked && so.turns < MOST_TURNS
  const scene = plan.next(canSwitch) ?? (untilAsked ? 'more' : undefined)
  if (scene === undefined) return false
  plan.played(scene, await SCENES[scene](battle, open))
  so.turns += 1
  return true
}

/** A single's scenes from the menu `first` on; gives the time each turn took. */
async function playSingle(battle: RoomBattle, first: OpenMenu): Promise<string[]> {
  const state = {
    plan: topPlan(battle.run.options.turns),
    so: { turns: 0, asked: false },
    since: Date.now(),
  }
  const times: string[] = []
  let open = first
  for (;;) {
    if (open.menu !== 'turn') {
      await sendIn(battle, open)
      state.so.asked = true
    } else if (!(await turnScene(battle, open, state))) return times
    open = await nextMenu(battle, open.name)
    if (open.menu === 'turn') times.push(seconds(battle.turn.from))
  }
}

/** A double's turns: both places picked on Showdown. */
async function playDouble(battle: RoomBattle, first: OpenMenu): Promise<string[]> {
  const { run } = battle
  const times: string[] = []
  let [open, played] = [first, 0]
  await tour(battle, 'first-menu')
  await pause(THINK_MS)
  while (played < run.options.turns) {
    if (open.menu === 'turn') {
      await doubleTurn(battle, open)
      played += 1
    } else await sendBoth(battle)
    open = await nextMenu(battle, open.name)
    if (open.menu === 'turn') times.push(seconds(battle.turn.from))
  }
  return times
}

/** Plays the top screen's scenes from the menu `first` on. */
export async function playTop(battle: RoomBattle, first: OpenMenu): Promise<void> {
  const { run } = battle
  const play = run.options.format === DOUBLES_FORMAT ? playDouble : playSingle
  const times = await play(battle, first)
  run.report.check('turns', true, `from Blue's pick to the next turn's menu: ${times.join(', ')}`)
}
