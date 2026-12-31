// The run in Showdown's battle room in a low window (#270, `--low`), where Showdown draws its
// buttons into the scene.
//
// With the new client, "Stacked" kept: in turn 1 at 1100 x 580 the player picks in the game, and
// the window grows to 620 while the turn plays, in one step and, if the turn still plays, in steps
// of 10 px. At each of the browser's frames the run notes our frame's box and Showdown's buttons
// under it. At the next menu the player picks on Showdown, Blue waits, and the tab is reloaded and
// the button pressed at 1100 x 580. Back at 1600 x 900 the bar says that the pick stands, and
// Blue's pick plays the turn.
//
// With the old client, at 1100 x 560 from the first menu: both screens show, and a pick by taps in
// the game counts.
//
// From the pages' text and layout: the buttons under our frame (by their boxes), the add-on's
// button, the bar's lines, the list's button, the picture's box and the server's log. From a
// picture that a person looks at: that both screens are in sight and whole, that the button's two
// lines read over the scene, and that no flash or cut shows. The run takes these frames and judges
// none of them by eye: low-window, grown, catching-up, line-top, line-both.
import {
  buttonsWatched,
  covered,
  frameShowed,
  seen,
  watchButtons,
  watchFrame,
} from '../e2e/live-room-seen.ts'
import { BATTLE_IN_SCENE, SHOWDOWN_BUTTONS } from '../e2e/live-room-windows.ts'
import type { Size } from '../src/web/addon/room-place.ts'
import { livePage } from './gen5-live-page.ts'
import type { OpenMenu } from './gen5-live-practice-steps.ts'
import { pause } from './gen5-live-waits.ts'
import { hook } from './gen5-moment-follow.ts'
import { checkLoads, nextMenu, type RoomBattle, seconds, startGame } from './gen5-room-battle.ts'
import { endBattle } from './gen5-room-end.ts'
import {
  flashVerdict,
  type Grown,
  grownVerdict,
  listVerdict,
  type Look,
  screensVerdict,
  wordsVerdict,
} from './gen5-room-low-verdict.ts'
import { movesOnShowdown, turnMenu, turnOf } from './gen5-room-reload.ts'
import { type Picked, picksOfChoice, type Verdict, verdictOf } from './gen5-room-reload-verdict.ts'
import type { RoomCheck } from './gen5-room-report.ts'
import { inGame, lineOf, pickOf } from './gen5-room-scenes.ts'
import { shownFor } from './gen5-room-top-double.ts'
import { setView, viewFault } from './gen5-room-views.ts'
import { blueMoves, blueSwitches } from './gen5-room-turn.ts'
import { DESKTOP } from './live-room-browser.ts'
import { failedNote, waitFor } from './live-room-game.ts'
import { saidOf, standing } from './live-room-log.ts'
import { lineVerdict } from './live-room-reload.ts'

/** The new client draws its buttons into the scene at the first, and under it at the second. */
const NEW_LOW: Size = { width: 1100, height: 580 }
const GROWN: Size = { width: 1100, height: 620 }
/** The old client draws its strip over the scene's foot there. */
const OLD_LOW: Size = { width: 1100, height: 560 }
const WAIT_MS = 3 * 60_000
const ARRIVE_MS = 10 * 60_000
const LOOK_MS = 500
/** Past the page's answer to the add-on. */
const ANSWER_MS = 2_000

const windowOf = ({ run, room }: RoomBattle) => ({ s: run.red, room })

/** Sizes Red's window so that the page shows both screens with no choice; a miss is left to the
 * checks. */
async function lowWindow({ run, game }: RoomBattle, size: Size): Promise<void> {
  await run.setSize(run.red, size)
  await waitFor('both screens in the low window', () =>
    game.locator('#room-view').isDisabled(),
  ).catch((error: unknown) => {
    run.report.note(String(error))
  })
  await pause(ANSWER_MS)
}

const isPlaying = async ({ game }: RoomBattle) =>
  (await livePage(game).progress())?.phase === 'playing'

/** Blue's pick, and the wait until Showdown's client offers the next turn's picks, under the scene
 * or in it. */
async function toNextButtons(battle: RoomBattle): Promise<void> {
  const { run, room } = battle
  const next = turnOf(battle) + 1
  const { moves, switches } = SHOWDOWN_BUTTONS[run.options.client]
  await blueMoves(battle)
  const offered = async () => {
    // The new turn's number stands beside the old one while the client fades it out.
    const turns = await run.red.locator(`#room-${room} .battle .turn`).allTextContents()
    const buttons = run.red.locator([moves, switches, BATTLE_IN_SCENE].join(', ')).first()
    return turns.includes(`Turn ${String(next)}`) && (await buttons.isVisible())
  }
  await waitFor(`Showdown's picks of turn ${String(next)}`, offered, WAIT_MS)
}

/** Grows the window from NEW_LOW to GROWN in steps of `by` px and gives what the browser's frames
 * showed; leaves the window low again. */
async function grow(battle: RoomBattle, by: number): Promise<Grown> {
  const { run } = battle
  const playing = await isPlaying(battle)
  await buttonsWatched({ s: run.red })
  for (let height = NEW_LOW.height + by; height <= GROWN.height; height += by) {
    await run.setSize(run.red, { width: GROWN.width, height })
    await pause(100)
  }
  const fault = await viewFault(battle, 'top')
  if (fault !== undefined) run.report.misses.push(`the grown window: ${fault}`)
  await pause(ANSWER_MS)
  await run.shots.red(`grown-by-${String(by)}`)
  const { frames, covered: under, boxes } = await buttonsWatched({ s: run.red })
  const still = await covered(windowOf(battle))
  run.report.note(
    `steps of ${String(by)} px: turn playing ${String(playing)}, frames ${boxes.join(', ')}`,
  )
  await lowWindow(battle, NEW_LOW)
  return { frames, covered: [...under, ...still.map((text) => `settled: ${text}`)], playing }
}

/** Turn 1 by taps in the low window, which then grows while the turn plays. */
async function growWhilePlaying(battle: RoomBattle, open: OpenMenu): Promise<void> {
  const { run, game } = battle
  await setView(battle, 'stacked')
  await setView(battle, 'top')
  await lowWindow(battle, NEW_LOW)
  await run.shots.red('low-window')
  await inGame(battle, open, pickOf(battle, open, 'move'), true)
  await watchButtons(windowOf(battle))
  await hook(game).uncapped(false)
  await toNextButtons(battle)
  const growths = [await grow(battle, GROWN.height - NEW_LOW.height)]
  if (await isPlaying(battle)) growths.push(await grow(battle, 10))
  else run.report.note('the turn was over before the steps of 10 px')
  await hook(game).uncapped()
  const { ok, saw } = grownVerdict(growths)
  run.report.check('lowGrown', ok, saw)
  await run.setSize(run.red, DESKTOP)
}

type Seeing = Look & { readonly words?: string | undefined }

/** The words of the add-on's button, or none while none shows. */
async function buttonWords({ run }: RoomBattle): Promise<string | undefined> {
  const button = run.red.locator('#irv-play')
  return (await button.isVisible()) ? ((await button.textContent()) ?? '') : undefined
}

/** What the player sees on the way: the game on its way, the frame and the add-on's button. */
async function look(battle: RoomBattle): Promise<Seeing | 'stands'> {
  const { run, game } = battle
  const showed = await frameShowed(run.red)
  const words = await buttonWords(battle)
  const failed = await failedNote(game)
  if (failed !== undefined) throw new Error(`the page says: ${failed}`)
  const now = await livePage(game).progress()
  const stands = now?.going === undefined && (now?.phase === 'menu' || now?.phase === 'playing')
  if (stands) return 'stands'
  return { going: now?.going !== undefined, showed, words }
}

/** Looks until the game stands at the turn, and judges the frame and the button on the way. */
async function onTheWay(battle: RoomBattle): Promise<void> {
  const { run } = battle
  const looks: Seeing[] = []
  const until = Date.now() + ARRIVE_MS
  let pictured = false
  for (let now = await look(battle); now !== 'stands'; now = await look(battle)) {
    if (Date.now() > until) throw new Error('the game did not come to the turn')
    looks.push(now)
    if (!pictured && now.words?.includes('catching up')) {
      pictured = true
      await run.shots.red('catching-up')
    }
    await pause(LOOK_MS)
  }
  const flash = flashVerdict(looks)
  run.report.check('lowFlash', flash.ok, flash.saw)
  const words = wordsVerdict(looks.filter(({ going }) => going).map((each) => each.words))
  run.report.check('lowWords', words.ok, `${words.saw}; ${seconds(battle.pressed)} to the turn`)
}

/** Picks on Showdown, reloads the tab and presses the button in the low window, with Blue still to
 * pick. */
async function reloadWithPick(
  first: RoomBattle,
  open: OpenMenu,
): Promise<{ after: RoomBattle; picks: Picked[] }> {
  const { run, room, game } = first
  const { red } = run
  const picks = await movesOnShowdown(first, open)
  await run.shots.red('picked-on-showdown')
  await run.setSize(red, NEW_LOW)
  // A write of the game file that the reload cuts short leaves no file.
  await waitFor('the kept game file', () => game.locator('#room-name').isEnabled(), WAIT_MS)
  await red.reload()
  await red.locator('#irv-play').waitFor({ timeout: WAIT_MS })
  await run.shots.red('after-reload')
  await red.evaluate(watchFrame)
  const after = await startGame(run, room, false)
  if (first.ctx.battle) after.ctx.battle = first.ctx.battle
  await onTheWay(after)
  await run.shots.red('at-turn')
  return { after, picks }
}

/** The bar's line of the standing pick at the menu, in the top screen and in both, and the list's
 * button. */
async function atTheMenu(battle: RoomBattle): Promise<void> {
  const { run, game } = battle
  const { heldBelow, held } = run.module.ROOM_SAID
  await setView(battle, 'top')
  const top = lineVerdict(await lineOf(battle, heldBelow), heldBelow)
  await run.shots.red('line-top')
  await setView(battle, 'stacked')
  const both = lineVerdict(await lineOf(battle, held), held)
  await run.shots.red('line-both')
  run.report.check('lowLine', top.ok && both.ok, `top: ${top.saw}; both: ${both.saw}`)
  const button = game.locator('#room-not-shown')
  const list = listVerdict({
    found: await button.count(),
    visible: await button.isVisible(),
    rows: await game.locator('#not-shown-rows li').count(),
  })
  run.report.check('lowList', list.ok, list.saw)
  await setView(battle, 'top')
}

/** Checks under `name` that the server's log shows each pick of `turn` as made. */
async function judged(
  battle: RoomBattle,
  name: RoomCheck,
  { turn, picks }: { turn: number; picks: readonly Picked[] },
): Promise<void> {
  const seenAs: Verdict[] = []
  const saw: string[] = []
  for (const pick of picks) {
    const shown = await shownFor(battle, turn, pick)
    seenAs.push(standing(pick.made, shown))
    saw.push(`picked ${saidOf(pick.made)}, the log shows ${saidOf(shown)}`)
  }
  const line = `turn ${String(turn)}: ${saw.join('; ') || 'no pick'}`
  battle.run.report.check(name, verdictOf(seenAs) === true, line)
}

/** The parties of each of `battles`' menus. */
function checkParties(run: RoomBattle['run'], battles: readonly RoomBattle[]): void {
  const sum = (key: 'checked' | 'same') =>
    battles.reduce((total, { ctx }) => total + ctx.parties[key], 0)
  const [checked, same] = [sum('checked'), sum('same')]
  const saw = `${String(same)} of ${String(checked)} menus`
  run.report.check('parties', checked > 0 && same === checked, saw)
}

async function playNew(first: RoomBattle, open: OpenMenu): Promise<void> {
  const { run } = first
  await growWhilePlaying(first, open)
  const second = await turnMenu(first, open, 'top')
  const turn = turnOf(first)
  checkLoads(first, 'before the reload')
  const { after, picks } = await reloadWithPick(first, second)
  await run.setSize(run.red, DESKTOP)
  const menu = await nextMenu(after, { name: 'the reload' })
  await atTheMenu(after)
  await blueSwitches(after)
  await judged(after, 'lowPicked', { turn, picks })
  await turnMenu(after, menu, 'top')
  await run.shots.red('turn-after-the-pick')
  run.report.check('turns', true, `the last turn took ${seconds(after.turn.from)}`)
  checkLoads(after, 'after the last turn')
  checkParties(run, [first, after])
  // Showdown's view as before the first press, at the desktop's size.
  await endBattle({ ...after, before: { ...after.before, view: first.before.view } })
}

/** Both screens of the old client's low window, by the picture's box, and a pick in the game. */
async function playOld(battle: RoomBattle, open: OpenMenu): Promise<void> {
  const { run, game } = battle
  await lowWindow(battle, OLD_LOW)
  const picture = await game.locator('#game canvas').first().boundingBox()
  const screens = screensVerdict({
    picture: picture ?? undefined,
    frame: (await seen(windowOf(battle))).frame !== undefined,
    choice: !(await game.locator('#room-view').isDisabled()),
  })
  run.report.check('lowBoth', screens.ok, screens.saw)
  await run.shots.red('low-window')
  const option = pickOf(battle, open, 'move')
  const turn = turnOf(battle)
  await inGame(battle, open, option, true)
  await run.shots.red('picked-in-game')
  await blueSwitches(battle)
  await judged(battle, 'lowGame', { turn, picks: picksOfChoice(open.request, option.choice) })
  await nextMenu(battle, open)
  await run.shots.red('menu-after')
  run.report.check('turns', true, `the last turn took ${seconds(battle.turn.from)}`)
  checkLoads(battle, 'after the last turn')
  checkParties(run, [battle])
  await run.setSize(run.red, DESKTOP)
  await endBattle(battle)
}

/** The run's part from the first menu `open` of the battle `first` on. */
export async function playLow(first: RoomBattle, open: OpenMenu): Promise<void> {
  if (first.run.options.client === 'new') await playNew(first, open)
  else await playOld(first, open)
}
