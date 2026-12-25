// A double's turns of the run with the real Emerald in Showdown's battle room (#251): a turn in
// which both Pokémon aim at a foe and the right one terastallizes, one in which the left one
// switches, then one picked on Showdown's own buttons for both (live-emerald-room-turns.ts). The
// game asks one Pokémon after the other; the status line names which, and one answer for both goes
// out. The server's log shows each pick: a move by the Pokémon's name, since Ally Switch moves it to
// the other place, a switch by its place.
import type { Protocol } from '@pkmn/protocol'

import { look } from '../e2e/live-emerald-keys.ts'
import { SHOWDOWN_BUTTONS } from '../e2e/live-room-windows.ts'
import { pause } from './gen5-live-waits.ts'
import { log } from './gen5-page.ts'
import type { RoomWant } from './live-emerald-practice-double.ts'
import type { PageMenu } from './live-emerald-practice-watch.ts'
import { type Battle, nextMenu, shot } from './live-emerald-room-battle.ts'
import {
  clickFirst,
  handedOut,
  judge,
  judgeGimmick,
  pressKeys,
  requestAt,
  shownAfter,
  type Clicked,
  type TurnsWay,
} from './live-emerald-room-turns.ts'
import { waitFor } from './live-room-game.ts'
import type { MenuKeys } from './wasm-run-choose-keys.ts'
import { type By, type Made, madeOf, marksOf, shownIn } from './live-room-log.ts'

/** Into the turn's playback, for its picture. */
const TURN_SHOT_MS = 6_000
/** For the client to draw its next buttons, or a move's targets. */
const DRAW_MS = 1_000
const SIDE = ['left', 'right'] as const

/** Whose lines show the pick at `place`. */
function byOf(request: Protocol.Request, place: number, { kind }: Made): By {
  if (kind === 'switch') return { side: `p1${place === 0 ? 'a' : 'b'}` }
  return { side: 'p1', name: request.side?.pokemon[place]?.name }
}

/** The status line names the Pokémon that the game asks. */
async function asksFor({ game }: Battle, name: string): Promise<void> {
  await waitFor(`the line that asks for ${name}`, async () =>
    (await game.locator('#status').textContent())?.includes(`for ${name}.`),
  )
}

/** The menu for the other Pokémon of the request, with nothing sent yet. */
async function secondMenu(battle: Battle, { rqid }: PageMenu, before: number): Promise<PageMenu> {
  const next = await nextMenu(battle)
  const sent = (await look(battle.keys)).choices.length
  if (next !== 'ended' && next.rqid === rqid && sent === before) return next
  throw new Error(
    `no menu for the second Pokémon: ${JSON.stringify(next)}, ${String(sent)} choices`,
  )
}

interface Sent {
  readonly request: Protocol.Request
  readonly turn: number
  readonly choice: string
  /** The keys of each menu, by the place it asked. */
  readonly keys: ReadonlyMap<number, MenuKeys>
  /** The lines of the log before the picks. */
  readonly from: number
}

/** The keys of each menu of one request, and the one choice that goes out. */
async function makeRound(battle: Battle, menu: PageMenu, want: RoomWant): Promise<Sent> {
  const { run, friend } = battle
  let round: InstanceType<typeof run.picks.DoubleRound> | undefined
  const from = (await friend.log()).length
  const keys = new Map<number, MenuKeys>()
  let current = menu
  for (;;) {
    const { request, turn, log: lines } = await requestAt(battle, current)
    round ??= new run.picks.DoubleRound(battle.party(request))
    const at = round.open(request, lines)
    await asksFor(battle, run.picks.nameAt(at))
    const act = run.picks.roomDoubleAct(at, want, run.random)
    const before = await pressKeys(battle, act, `menu-${SIDE[at.place] ?? ''}`)
    keys.set(at.place, act.keys)
    const choice = round.made(at, act)
    if (choice !== undefined) {
      await handedOut(battle, before, choice)
      return { request, turn, choice, keys, from }
    }
    current = await secondMenu(battle, current, before)
  }
}

/** The aimed move and the Tera of the words, as the turn's lines show them. True where the lines
 * show whom an aimed move aimed at; without that the run judges no aim. */
function judgeMarks(
  { run }: Battle,
  lines: readonly string[],
  { turn, word, by, found }: { turn: number; word: string; by: By; found: boolean },
): boolean {
  const { target, tera } = marksOf(lines, turn, by)
  const [, , aimed = '0'] = word.split(' ')
  if (word.endsWith('terastallize'))
    run.report.check('tera', tera, `${by.name ?? by.side}: ${word}, Tera ${String(tera)}`)
  if (!found || Number(aimed) <= 0) return false
  const saw = `${by.name ?? by.side}: ${word}`
  if (target === undefined) run.report.note(`aim not shown: ${saw}`)
  else run.report.check('aimed', target.startsWith('p2'), `${saw} aimed at ${target}`)
  return target !== undefined
}

/** One place's pick in the log: whether it stands as made and is of the wanted kind, and whether the
 * log shows its aim. */
async function judgePlace(battle: Battle, sent: Sent, place: number, word: string) {
  const { request, turn, from } = sent
  const made = madeOf(request, word, place)
  const forced = request.requestType !== 'move'
  const by = byOf(request, place, made)
  const read = (lines: readonly string[]) =>
    forced ? shownIn(['|turn|0', ...lines.slice(from)], 0, by) : shownIn(lines, turn, by)
  const shown = await shownAfter(battle, read)
  const found = judge(battle, made, shown, forced ? undefined : made.kind)
  // A Pokémon that terastallizes does so before any move, whether it gets to move or not.
  const aimShown =
    !forced &&
    made.kind === 'move' &&
    judgeMarks(battle, await battle.friend.log(), { turn, word, by, found })
  return { found, aimShown }
}

/** A turn's or a forced switch's picks by the keys, checked in the log. */
async function keyRound(battle: Battle, menu: PageMenu, want: RoomWant): Promise<boolean> {
  const sent = await makeRound(battle, menu, want)
  // A turn's menus: Blue picks too. A forced switch is Red's alone here.
  if (want !== 'forced') await battle.friend.move()
  await pause(TURN_SHOT_MS)
  await shot(battle.run, 'turn')
  let all = true
  let aimShown = false
  const words = sent.choice.replace(/\|\d+$/, '').split(', ')
  for (const [place, word] of words.entries()) {
    if (word === 'pass') continue
    const judged = await judgePlace(battle, sent, place, word)
    const { found } = judged
    const pressed = sent.keys.get(place)
    if (found && pressed !== undefined) await judgeGimmick(battle, pressed)
    all = found && all
    aimShown = judged.aimShown || aimShown
  }
  return all && WANTED[want](words, aimShown)
}

/** Whether a turn gave what the plan asked for. A request may allow no aimed move or no switch, and
 * a charging turn shows no aim; the run picks again then. */
const WANTED: Record<RoomWant, (words: readonly string[], aimShown: boolean) => boolean> = {
  aim: (_, aimShown) => aimShown,
  switch: (words) => words.some((word) => word.startsWith('switch')),
  forced: () => true,
}

/** A move for each Pokémon of the request on Showdown's own buttons, with a target where the client
 * asks for one. */
async function clickBoth(battle: Battle, request: Protocol.Request): Promise<Clicked[]> {
  const { run } = battle
  const { moves, targets } = SHOWDOWN_BUTTONS[run.options.client]
  const clicked: Clicked[] = []
  const asked = run.picks.askedPlaces(request)
  for (const place of asked) {
    const name = await clickFirst(battle, moves)
    await pause(DRAW_MS)
    if (await run.red.locator(targets).first().isVisible()) await clickFirst(battle, targets)
    await pause(DRAW_MS)
    const made: Made = { kind: 'move', name }
    clicked.push({ made, by: byOf(request, place, made) })
  }
  log(`Red picked ${String(clicked.length)} Pokémon on Showdown`)
  return clicked
}

export const DOUBLE_TURNS: TurnsWay<RoomWant> = {
  plan: ['aim', 'switch'],
  forced: 'forced',
  key: keyRound,
  clicks: clickBoth,
}
