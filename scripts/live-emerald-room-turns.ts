// The turns of the run with the real Emerald in Showdown's battle room (#248): a move, a switch and
// a move by the keys in the game, then a turn picked on Showdown's own button while the player is
// back in Showdown's view, from where "Back to Emerald" shows the game a turn further. Each pick is
// read in the server's log as Blue holds it. A pick that no line can show, such as that of a
// Pokémon that fainted first, is made again at a later turn.
import { look, playFrames, pressMenu } from '../e2e/live-emerald-keys.ts'
import { seen } from '../e2e/live-room-seen.ts'
import { SHOWDOWN_BUTTONS } from '../e2e/live-room-windows.ts'
import { pause } from './gen5-live-waits.ts'
import { log } from './gen5-page.ts'
import type { RunAct } from './live-emerald-practice-picks.ts'
import type { PageMenu } from './live-emerald-practice-watch.ts'
import { type Battle, nextMenu, shot } from './live-emerald-room-battle.ts'
import { pickVerdict } from './live-emerald-room-checks.ts'
import { refreshStore, waitFor } from './live-room-game.ts'
import { type Made, madeOf, shownIn, type Shown } from './live-room-log.ts'
import { KEY_TIMING } from './wasm-run-choose-keys.ts'

/** The menus after which the run gives up on its picks. */
const MENUS = 12
const LOG_MS = 60_000
const CHOICE_MS = 60_000
/** The client plays the last turn first, then shows its buttons. */
const BUTTONS_MS = 90_000
/** Into the turn's playback, for its picture. */
const TURN_SHOT_MS = 6_000
const GAME_PICKS = ['move', 'switch', 'move'] as const

/** The open menu with the request it stands for and the battle's turn. */
async function requestAt({ run, game, store }: Battle, { rqid }: PageMenu) {
  const found = await waitFor('the request of the menu', async () => {
    await refreshStore(game, store)
    const now = run.picks.storedIn(store)
    return now.request?.rqid === rqid ? { request: now.request, turn: now.turn } : undefined
  })
  return found
}

/** What the log shows of Red's pick: in turn `turn`, or among the lines after the first `from`. */
async function shownAfter(
  { friend }: Battle,
  read: (lines: readonly string[]) => Shown | undefined,
): Promise<Shown | undefined> {
  const until = Date.now() + LOG_MS
  for (;;) {
    const shown = read(await friend.log())
    if (shown !== undefined || Date.now() > until) return shown
    await pause(500)
  }
}

/** Presses the act's keys on the canvas, which has the focus then, and holds the page to its
 * choice. */
async function pressAct(battle: Battle, act: RunAct) {
  const { run, game, keys } = battle
  await game.locator('#screen').click()
  const before = (await look(keys)).choices.length
  await playFrames(keys, KEY_TIMING.screen)
  await pressMenu(keys, act.keys, (name) => shot(run, `menu-${name}`))
  const got = await waitFor(
    `the page's choice for ${act.kind}`,
    async () => (await look(keys)).choices.at(before),
    CHOICE_MS,
  )
  if (got.choice !== act.choice)
    throw new Error(`the page handed out ${got.choice}, the keys picked ${String(act.choice)}`)
  return got.choice
}

/** A menu's pick by the keys, checked in the log; true where the log shows it as made and it is
 * of the wanted kind. A forced switch is of any. */
export async function keyTurn(
  battle: Battle,
  menu: PageMenu,
  want: 'move' | 'switch',
): Promise<boolean> {
  const { run, friend } = battle
  const { request, turn } = await requestAt(battle, menu)
  const act = run.picks.roomAct(request, want, run.random)
  const from = (await friend.log()).length
  const choice = await pressAct(battle, act)
  const made = madeOf(request, choice)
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
  // Where the request allows no switch, the act is another.
  return found && (forced || act.kind === want)
}

/** Books the pick's verdict under its check; a forced switch has none of its own. */
function judge(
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
async function backToShowdown({ run, room, game }: Battle): Promise<void> {
  const { red, report } = run
  await game.locator('#room-back').click()
  await waitFor('the way to Showdown’s view', async () => {
    return (await seen({ s: red, room })).frame === undefined
  })
  const view = await seen({ s: red, room })
  report.check('away', view.scene !== undefined, `the scene at ${JSON.stringify(view.scene)}`)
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

/** Books the pick made on Showdown; `silent` where the game handed out none. False where no line
 * can show it. */
function judgeShowdown(
  { run }: Battle,
  made: Made,
  shown: Shown | undefined,
  silent: boolean,
): boolean {
  const { verdict, saw } = pickVerdict(made, shown)
  if (verdict === 'unseen') {
    run.report.note(`picked on Showdown again later: ${saw}`)
    return false
  }
  const ok = verdict === 'found' && silent
  run.report.check('showdown', ok, `${saw}; ${silent ? 'no' : 'a'} pick of the game went out`)
  return true
}

/** A turn picked on Showdown's own button from Showdown's view; gives the menu after it, at which
 * the player is back in the game, and whether the log showed the pick. */
async function showdownTurn(battle: Battle, menu: PageMenu) {
  const { run, keys, friend } = battle
  const { turn } = await requestAt(battle, menu)
  const before = await look(keys)
  await backToShowdown(battle)
  const button = run.red.locator(SHOWDOWN_BUTTONS[run.options.client].moves).first()
  await button.waitFor({ timeout: BUTTONS_MS })
  const name = (await button.innerText()).split('\n')[0]?.trim() ?? ''
  await button.click({ timeout: BUTTONS_MS })
  log(`Red clicks ${name} on Showdown`)
  await friend.move()
  const next = await nextMenu(battle)
  const shown = await shownAfter(battle, (lines) => shownIn(lines, turn, 'p1'))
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
  return { next, found: judgeShowdown(battle, { kind: 'move', name }, shown, silent) }
}

/** The run's turns from the first menu on, until each pick stands in the log. */
export async function playTurns(battle: Battle, first: PageMenu): Promise<void> {
  let menu: PageMenu = first
  let done = 0
  for (let count = 0; count < MENUS; count += 1) {
    const { request } = await requestAt(battle, menu)
    const forced = request.requestType !== 'move'
    const want = GAME_PICKS[done]
    if (!forced && want === undefined) {
      const turn = await showdownTurn(battle, menu)
      if (turn.found) return
      menu = turn.next
      continue
    }
    const found = await keyTurn(battle, menu, forced ? 'switch' : (want ?? 'move'))
    if (found && !forced) done += 1
    const next = await nextMenu(battle)
    if (next === 'ended') throw new Error('the battle ended before the run’s picks were made')
    menu = next
  }
  throw new Error(`${String(MENUS)} menus without all of the run's picks in the log`)
}
