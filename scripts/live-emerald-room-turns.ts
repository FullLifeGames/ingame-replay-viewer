// The turns of the run with the real Emerald in Showdown's battle room (#248): the picks by the keys
// in the game, then a turn picked on Showdown's own buttons while the player is back in Showdown's
// view, from where "Back to Emerald" shows the game a turn further. Each pick is read in the server's
// log as Blue holds it. A pick that no line can show, such as that of a Pokémon that fainted first,
// is made again at a later turn. A single plays a move, a switch and a move by the keys; a double's
// picks are in live-emerald-room-double.ts.
import type { Protocol } from '@pkmn/protocol'

import { look, playFrames, pressMenu } from '../e2e/live-emerald-keys.ts'
import { seen } from '../e2e/live-room-seen.ts'
import { SHOWDOWN_BUTTONS } from '../e2e/live-room-windows.ts'
import { pause } from './gen5-live-waits.ts'
import { log } from './gen5-page.ts'
import type { RunAct } from './live-emerald-practice-picks.ts'
import type { PageMenu } from './live-emerald-practice-watch.ts'
import { type Battle, nextMenu, shot } from './live-emerald-room-battle.ts'
import { gimmickShown, isPicked } from './live-emerald-practice-verdict.ts'
import { pickVerdict } from './live-emerald-room-checks.ts'
import { madeIn } from './live-emerald-room-whole.ts'
import { refreshStore, waitFor } from './live-room-game.ts'
import { type By, type Made, shownIn, type Shown } from './live-room-log.ts'
import { gimmickOf, KEY_TIMING, type MenuKeys } from './wasm-run-choose-keys.ts'

/** The menus after which the run gives up on its picks. */
const MENUS = 12
const LOG_MS = 60_000
const CHOICE_MS = 60_000
/** The client plays the last turn first, then shows its buttons. */
const BUTTONS_MS = 90_000
/** Into the turn's playback, for its picture. */
const TURN_SHOT_MS = 6_000

/** A pick made by a click on Showdown, and whose lines of the log show it. */
export interface Clicked {
  readonly made: Made
  readonly by: string | By
}

/** How a single or a double plays the run's turns. */
export interface TurnsWay<W extends string = string> {
  /** The turns by the keys, before the one picked on Showdown. */
  readonly plan: readonly W[]
  /** The wish of a forced switch. */
  readonly forced: W
  /** A turn's or a forced switch's picks by the keys, checked in the log; true where each stands as
   * made and the turn was the wanted one. */
  key(battle: Battle, menu: PageMenu, want: W): Promise<boolean>
  /** Makes the open request's picks by clicks on Showdown's buttons. */
  clicks(battle: Battle, request: Protocol.Request): Promise<Clicked[]>
}

/** The open menu with the request it stands for, the battle's log and its turn. */
export async function requestAt({ run, game, store }: Battle, { rqid }: PageMenu) {
  const found = await waitFor('the request of the menu', async () => {
    await refreshStore(game, store)
    const now = run.picks.storedIn(store)
    const { request, log: lines, turn } = now
    return request?.rqid === rqid ? { request, log: lines, turn } : undefined
  })
  return found
}

/** What the log shows of Red's pick: in turn `turn`, or among the lines after the first `from`.
 * Blue answers a forced switch of its own meanwhile, which can stop the turn before that line. */
export async function shownAfter(
  { friend }: Battle,
  read: (lines: readonly string[]) => Shown | undefined,
): Promise<Shown | undefined> {
  const until = Date.now() + LOG_MS
  for (;;) {
    const shown = read(await friend.log())
    if (shown !== undefined || Date.now() > until) return shown
    await friend.sendIn()
    await pause(500)
  }
}

/** Presses the act's keys on the game, which has the focus then; gives the choices the page had
 * handed out before. The pictures of the menu take `name`. */
export async function pressKeys(
  { run, game, keys }: Battle,
  act: Pick<RunAct, 'keys'>,
  name: string,
): Promise<number> {
  await game.locator('#stage').click()
  const before = (await look(keys)).choices.length
  await playFrames(keys, KEY_TIMING.screen)
  await pressMenu(keys, act.keys, (part) => shot(run, `${name}-${part}`))
  return before
}

/** Holds the page to the choice it hands out after the `before` ones. */
export async function handedOut({ keys }: Battle, before: number, wanted: string | undefined) {
  const got = await waitFor(
    `the page's choice ${String(wanted)}`,
    async () => (await look(keys)).choices.at(before),
    CHOICE_MS,
  )
  if (got.choice !== wanted)
    throw new Error(`the page handed out ${got.choice}, the keys picked ${String(wanted)}`)
  return got.choice
}

/** Holds the server's log to the Mega Evolution or Z-Move that the keys switched on. */
export async function judgeGimmick({ run, friend }: Battle, keys: MenuKeys): Promise<void> {
  const gimmick = gimmickOf(keys)
  if (!isPicked(gimmick)) return
  const shown = gimmickShown(gimmick, await friend.log())
  run.report.check('gimmick', shown, `${gimmick} by the keys, ${shown ? 'in' : 'not in'} the log`)
}

/** A menu's pick by the keys, checked in the log; true where the log shows it as made and it is
 * of the wanted kind. A forced switch is of any. */
async function keyTurn(battle: Battle, menu: PageMenu, want: 'move' | 'switch'): Promise<boolean> {
  const { run, friend } = battle
  const { request, turn } = await requestAt(battle, menu)
  const act = run.picks.roomAct(request, want, run.random, battle.party(request))
  const from = (await friend.log()).length
  const before = await pressKeys(battle, act, 'menu')
  const choice = await handedOut(battle, before, act.choice)
  const made = madeIn(request, choice)
  // A turn's menu: Blue picks too. A forced switch is Red's alone.
  const forced = act.kind === 'forced'
  if (!forced) await friend.move()
  await pause(TURN_SHOT_MS)
  await shot(run, 'turn')
  const read = forced
    ? (lines: readonly string[]) => shownIn(['|turn|0', ...lines.slice(from)], 0, 'p1')
    : (lines: readonly string[]) => shownIn(lines, turn, 'p1')
  const shown = await shownAfter(battle, read)
  const found = judge(battle, made, shown, forced ? undefined : act.kind)
  // A Pokémon that fainted first shows no gimmick.
  if (found) await judgeGimmick(battle, act.keys)
  // Where the request allows no switch, the act is another.
  return found && (forced || act.kind === want)
}

/** Books the pick's verdict under its check; a forced switch has none of its own. */
export function judge(
  { run }: Battle,
  made: Made,
  shown: Shown | undefined,
  kind: string | undefined,
): boolean {
  const { verdict, saw } = pickVerdict(made, shown)
  log(`the pick: ${verdict}, ${saw}`)
  const check = kind === 'move' || kind === 'switch' ? kind : undefined
  if (verdict === 'fault') {
    if (check === undefined) run.report.misses.push(`a forced switch: ${saw}`)
    else run.report.check(check, false, saw)
  } else if (verdict === 'found' && check !== undefined) run.report.check(check, true, saw)
  else if (verdict === 'unseen') run.report.note(`picked again later: ${saw}`)
  return verdict === 'found'
}

/** "Back to Showdown's view": the frame goes, and the scene shows. */
export async function backToShowdown({ run, room, game }: Battle): Promise<void> {
  const { red, report } = run
  await game.locator('#room-back').click()
  await waitFor('the way to Showdown’s view', async () => {
    return (await seen({ s: red, room })).frame === undefined
  })
  const view = await seen({ s: red, room })
  const wide = view.larger === undefined ? '' : ', the column still wide'
  const away = view.scene !== undefined && view.larger === undefined
  report.check('away', away, `the scene at ${JSON.stringify(view.scene)}${wide}`)
  await shot(run, 'hidden')
}

/** "Back to Emerald": the frame shows again. */
async function backToGame({ run, room }: Battle): Promise<void> {
  const { red } = run
  const button = red.locator('#irv-play')
  await waitFor('the way back', async () => (await button.textContent()) === 'Back to Emerald')
  await button.click()
  await waitFor('the frame', async () => (await seen({ s: red, room })).frame !== undefined)
  await shot(run, 'shown')
}

/** Books the picks made on Showdown; `silent` where the game handed out none. False where no line
 * can show one of them. */
function judgeShowdown(
  { run }: Battle,
  picks: readonly { made: Made; shown: Shown | undefined }[],
  silent: boolean,
): boolean {
  const verdicts = picks.map(({ made, shown }) => pickVerdict(made, shown))
  const saw = verdicts.map((each) => each.saw).join('; ')
  if (verdicts.some(({ verdict }) => verdict === 'unseen')) {
    run.report.note(`picked on Showdown again later: ${saw}`)
    return false
  }
  const ok = verdicts.every(({ verdict }) => verdict === 'found') && silent
  run.report.check('showdown', ok, `${saw}; ${silent ? 'no' : 'a'} pick of the game went out`)
  return true
}

/** A turn picked on Showdown's own buttons from Showdown's view; gives the menu after it, at which
 * the player is back in the game, and whether the log showed the picks. */
export async function showdownTurn(battle: Battle, menu: PageMenu, way: TurnsWay) {
  const { run, keys, friend } = battle
  const { request, turn } = await requestAt(battle, menu)
  const before = await look(keys)
  await backToShowdown(battle)
  const clicked = await way.clicks(battle, request)
  await friend.move()
  const next = await nextMenu(battle)
  const picks: { made: Made; shown: Shown | undefined }[] = []
  for (const { made, by } of clicked) {
    const shown = await shownAfter(battle, (lines) => shownIn(lines, turn, by))
    picks.push({ made, shown })
  }
  await backToGame(battle)
  if (next === 'ended') throw new Error('the battle ended in the turn picked on Showdown')
  const after = await look(keys)
  const [from, to] = [before.status?.frame ?? 0, after.status?.frame ?? 0]
  const further = to > from && next.number > menu.number
  run.report.check(
    'back',
    further,
    `menu ${String(menu.number)} then ${String(next.number)}, frame ${String(from)} then ${String(to)}`,
  )
  const silent = after.choices.length === before.choices.length
  return { next, found: judgeShowdown(battle, picks, silent) }
}

/** Clicks the first button of Showdown's that `selector` finds, and gives its first line. */
export async function clickFirst({ run }: Battle, selector: string): Promise<string> {
  const button = run.red.locator(selector).first()
  await button.waitFor({ timeout: BUTTONS_MS })
  const name = (await button.innerText()).split('\n')[0]?.trim() ?? ''
  await button.click({ timeout: BUTTONS_MS })
  log(`Red clicks ${name} on Showdown`)
  return name
}

/** A single's turns: the wishes by the keys, and one move on Showdown. */
export const SINGLE_TURNS: TurnsWay<'move' | 'switch'> = {
  plan: ['move', 'switch', 'move'],
  forced: 'switch',
  key: keyTurn,
  clicks: async (battle) => {
    const name = await clickFirst(battle, SHOWDOWN_BUTTONS[battle.run.options.client].moves)
    return [{ made: { kind: 'move', name }, by: 'p1' }]
  },
}

/** The run's turns from the first menu on, until each pick stands in the log. */
export async function playTurns(battle: Battle, first: PageMenu, way: TurnsWay): Promise<void> {
  let menu: PageMenu = first
  let done = 0
  for (let count = 0; count < MENUS; count += 1) {
    const { request, turn } = await requestAt(battle, menu)
    battle.run.times.menu(turn, Date.now())
    const forced = request.requestType !== 'move'
    const want = way.plan[done]
    if (!forced && want === undefined) {
      const picked = await showdownTurn(battle, menu, way)
      if (picked.found) return
      menu = picked.next
      continue
    }
    const found = await way.key(battle, menu, forced || want === undefined ? way.forced : want)
    if (found && !forced) done += 1
    const next = await nextMenu(battle)
    if (next === 'ended') throw new Error('the battle ended before the run’s picks were made')
    menu = next
  }
  throw new Error(`${String(MENUS)} menus without all of the run's picks in the log`)
}
