// The Gen 5 backend's rule for each kind of battle script event (#107): a table that tsc holds
// complete, as Gen 3's HANDLERS (src/gen3/translate/index.ts), so a new kind in the battle script
// fails the build until it has a rule here, and an event of a kind outside the table fails by
// name. Each rule says what becomes of its event; the kinds that Black 2 does not play yet are
// listed as unplayed, each a rest for the gate (#110, lane plan D8). Every event before the first
// turn that would play is the game's own: BtlServerFlow_StartBattle runs the leads' switch-in
// effects before the server holds (#109, lane plan D3). A line Black 2 lacks that has words of
// its own prints in the game's text box (#118).
import {
  disguiseDetail,
  emptyMessageDetail,
  silentDetail,
  unnamedWinnerDetail,
} from '../../script/details.ts'
import { tie, won } from '../../script/end-words.ts'
import type { ScriptEvent } from '../../script/events.ts'
import { logLine } from '../../script/lines.ts'
import { fieldEffectOf } from './field-effects.ts'
import { type Gen5Fallback, lineFallback, unplayedFallbacks } from './fallbacks.ts'
import { olderCantDetail, olderStartDetail } from './older.ts'

/** What becomes of an event. `park`: the park shows it (#106). `game`: the game shows it itself.
 * `boundary`: it parts the blocks, and the check of the turn that ended goes out at it
 * (turn-check.ts). `play`: the writer plays it where its Pokémon stand in place
 * (moves.ts), a switch-in as its switch, drag or send-in (switches.ts), a faint as the server's
 * faint (faints.ts), an effect by its module (effects.ts), and a charge skip (charge.ts).
 * `unplayed`: Black 2 does not play it yet. `print`: Black 2 has no line for it, and `text`
 * prints in its text box (printed.ts). `line`: Black 2 has no line for it, and nothing shows.
 * `illusion`: the end of a disguise of the player's own Zoroark, which the game holds, and
 * `listed`: one it does not hold, which own-illusion.ts lists (#199). */
export type Outcome =
  | { readonly as: 'park' | 'game' | 'boundary' | 'play' | 'unplayed' | 'illusion' | 'listed' }
  | { readonly as: 'print'; readonly text: string }
  | { readonly as: 'line'; readonly detail: string }

/** The event of one kind, also where one event type carries two kinds (`sideStart | sideEnd`). */
export type EventOf<K extends ScriptEvent['kind']> = ScriptEvent extends infer E
  ? E extends { readonly kind: infer Kinds }
    ? K extends Kinds
      ? E
      : never
    : never
  : never

type Rule<K extends ScriptEvent['kind']> = (event: EventOf<K>) => Outcome

const PLAY = { as: 'play' } as const

const park = (): Outcome => ({ as: 'park' })
const play = (): Outcome => PLAY
const unplayed = (): Outcome => ({ as: 'unplayed' })
const line = (detail: string): Outcome => ({ as: 'line', detail })
const print = (text: string): Outcome => ({ as: 'print', text })
/** A line Black 2 lacks where `detail` names one, else the event plays. */
const lineOr = (detail: string | undefined): Outcome => (detail === undefined ? PLAY : line(detail))

const RULES = {
  player: park,
  teamSize: park,
  battleStart: park,
  turn: () => ({ as: 'boundary' }),
  switchIn: play,
  faint: play,
  // Lane plan D14: the game keeps the disguise's Pokémon in place (party-state.ts). A live battle's
  // near Zoroark stands under its own disguise (own-illusion.ts).
  replace: () => line(disguiseDetail()),
  // A message with no words would print no page (#118).
  message: (event) => (event.text.trim() === '' ? line(emptyMessageDetail()) : print(event.text)),
  // A winner neither player of the intro is has no name to print (#118, gen5-print-win); no
  // command follows the last block, and the page names how the battle ended (lane plan D5).
  win: (event) =>
    event.side === undefined ? line(unnamedWinnerDetail(event.name)) : print(won(event.name)),
  tie: () => print(tie()),
  move: play,
  prepare: play,
  anim: play,
  // #139, D7: Gen 1's partial trapping stops a move, which no Gen 5 line says (older.ts).
  cant: (event) => lineOr(olderCantDetail(event)),
  miss: play,
  ohko: unplayed,
  noTarget: unplayed,
  immune: play,
  fail: play,
  block: play,
  damage: play,
  heal: play,
  setHp: unplayed,
  status: play,
  cureStatus: play,
  cureTeam: play,
  statChange: play,
  statLimit: play,
  statReset: play,
  negativeStatReset: play,
  crit: play,
  effectiveness: play,
  hitCount: play,
  // #139, D7: Gen 1's Reflect and Light Screen guard one Pokémon (older.ts).
  effectStart: (event) => lineOr(olderStartDetail(event)),
  effectEnd: play,
  effectActivate: play,
  transform: unplayed,
  formChange: unplayed,
  terastallize: unplayed,
  megaEvolve: unplayed,
  singleTurn: play,
  singleMove: play,
  copyBoost: play,
  // Lane plan D2: ServerControl_TurnCheckWeather puts no line for a weather's turn.
  weather: (event) =>
    event.phase === 'upkeep'
      ? line(silentDetail(`a turn of ${event.weather.toLowerCase()}`))
      : PLAY,
  sideStart: play,
  sideEnd: play,
  fieldActivate: play,
  item: play,
  itemEnd: play,
  ability: play,
  // Only Gen 7 logs the Z-Move lines (#131), and the Gen 5 backend plays Gen 1 to 5 alone.
  zPower: unplayed,
  zBroken: unplayed,
  // Only Gen 6 and later log the terrains (#131); the rooms and Gravity play (field-effects.ts, #202).
  fieldStart: (event) => (fieldEffectOf(event) === undefined ? unplayed() : PLAY),
  fieldEnd: (event) => (fieldEffectOf(event) === undefined ? unplayed() : PLAY),
  // Only a double logs these (#157). Ally Switch's swap plays (ally-switch.ts, #202); a Pledge
  // move's wait and combination move no Pokémon.
  swap: play,
  waiting: unplayed,
  combine: unplayed,
} satisfies { readonly [K in ScriptEvent['kind']]: Rule<K> }

/** Every kind of battle script event, by the table that holds each one. Some share a move's ID,
 * as `block` and `transform` do, so the scan for move IDs (scripts/gen5-bw2-move-ids.ts) leaves
 * them out. */
export const EVENT_KINDS: ReadonlySet<string> = new Set(Object.keys(RULES))

/** The rule of `event`'s kind; throws by name for a kind with none. */
export function ruleOf(event: ScriptEvent): Rule<ScriptEvent['kind']> {
  const rules = RULES as unknown as Partial<Record<string, Rule<ScriptEvent['kind']>>>
  const rule = rules[event.kind]
  if (rule === undefined) {
    throw new Error(`no Gen 5 rule for the event kind ${event.kind} (${logLine(event.line)})`)
  }
  return rule
}

/** For each event, whether the first turn began before it: the switch-ins before it are the
 * leads, which the game sends out itself. */
export function afterLeads(events: readonly ScriptEvent[]): boolean[] {
  const first = events.findIndex((event) => event.kind === 'turn')
  return events.map((_, i) => first !== -1 && i > first)
}

/** Outcomes by log line that stand in place of the rules': the end of a disguise of the player's
 * own Zoroark (own-illusion.ts). */
export type Outcomes = ReadonlyMap<number, Outcome>

/** What becomes of each event, by `own` or its rule; before the first turn the game plays it
 * itself, the Transform of a leading Imposter too, which no block plays later (#241). */
export function outcomesOf(events: readonly ScriptEvent[], own?: Outcomes): Outcome[] {
  const after = afterLeads(events)
  return events.map((event, i) => {
    const outcome = own?.get(event.line) ?? ruleOf(event)(event)
    const byItself = outcome.as === 'play' || event.kind === 'transform'
    return byItself && after[i] !== true ? { as: 'game' } : outcome
  })
}

/** A fallback for each event that Black 2 does not play yet or whose line it lacks and does not
 * print, in event order. */
export function ruleFallbacks(events: readonly ScriptEvent[], own?: Outcomes): Gen5Fallback[] {
  const outcomes = outcomesOf(events, own)
  return events.flatMap((event, i) => {
    const outcome = outcomes[i]
    if (outcome?.as === 'unplayed') return unplayedFallbacks(event, 'a kind it does not play')
    if (outcome?.as === 'line') return [lineFallback(event, outcome.detail)]
    return []
  })
}
