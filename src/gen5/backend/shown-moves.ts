// The moves that a foe's Imprison seals in Black 2's menu (#226, lane plan D2). CheckImprison
// (pokebw2's src/battle/btl_field.c) looks for the player's move among the moves that the client
// holds for the foe, and a live battle's party gives a foe only the moves the log showed before the
// first menu (live-party.ts). So while a foe's Imprison stands, SC_OP_UPDATE_MOVE gives the client
// the moves the log has shown of it: the ones so far as the Imprison starts, then each later one in
// its own block, by a move or a `cant` of its own, or by the `cant` of a Pokémon that its Imprison
// stopped: where one foe alone seals, that foe knows the move. A block reads the log up to its own
// event alone, so it stays as the game played it while the log grows. For a move the log has not
// shown, Showdown's own words tell the player. The menu may bar no move that Showdown offers, so
// what the foe may no longer know, or never did, stays out:
// - Mimic, Sketch and the move that Mimic took, since they change with the foe's stay;
// - a move that another one called or that Snatch took, and that a bar stopped, since that line
//   names it like an own one;
// - every move from before its last send-in, where the foe's team holds a Pokémon with Illusion:
//   the log may have shown a Zoroark's moves under this one's name.
// A foe that transformed seals nothing in the client, whose copy may hold other moves (seals.ts). A
// replay's parties hold the log's sets from the start, and nobody opens its menu. Pure: every
// number of the game comes in from build/gen5/bw2.json.
import type { BattleScript, ScriptEvent } from '../../script/events.ts'
import type { PokemonRef } from '../../script/types.ts'
import type { ServerCommand } from '../server-cmd.ts'
import type { BattleState } from './battle-state.ts'
import { effectId, gen5Move } from './names.ts'
import { canPose } from './party-state.ts'
import { revealedSets } from './revealed.ts'
import { isSeal, unsealed } from './seals.ts'
import { isOf, selectedBy, type Stay, stayOf } from './used-moves.ts'

/** The moves that leave their place to another one as they work. */
const REPLACED: ReadonlySet<string | undefined> = new Set(['mimic', 'sketch'])

/** The move that empties a slot: the menu bars it never. */
const NO_MOVE = 'Struggle'

/** SC_OP_UPDATE_MOVE's cap on the move's PP, where 0 stands for none, and C's TRUE as its flag for
 * both of the client's copies, the one for the battle and the one for the stay. */
const NO_CAP = 0
const BOTH_COPIES = 1

/** What the client holds of a foe: its moves, a slot each; and the moves that its Imprison stopped
 * by the log. */
interface MoveCopy {
  readonly slots: (number | undefined)[]
  stopped: readonly number[]
}

/** The copies of the foe's party, by mon ID. */
export type MoveCopies = ReadonlyMap<number, MoveCopy>

/** The moves of the foe's party at the battle's start, whose slots `monIds` name in order. */
export const moveCopies = (
  moves: readonly (readonly string[])[],
  monIds: readonly number[],
): MoveCopies =>
  new Map(
    monIds.map((monId, slot) => [
      monId,
      { slots: (moves[slot] ?? []).map((name) => gen5Move(name)), stopped: [] },
    ]),
  )

/** What the writes read: the battle, where the event stands, and in a live battle the moves the
 * client holds for the foes. */
interface ShownScene {
  readonly state: Pick<BattleState, 'standing' | 'inPlace' | 'seals'>
  readonly script: Pick<BattleScript, 'teams' | 'events'>
  readonly at: number
  readonly copies: MoveCopies | undefined
}

/** Whether the event at `at` stops a move that its Pokémon did not select: one that its own move
 * called or its Snatch took, as Gravity stops Metronome's Fly. The Pokémon has acted before it. */
function stopsCall(events: readonly ScriptEvent[], at: number): boolean {
  const event = events[at]
  return event?.kind === 'cant' && selectedBy({ events, at }, event.who).acted
}

/** The moves that Mimic brought the Pokémon of `stay` in `events`. */
const mimicked = (events: readonly ScriptEvent[], stay: Stay): number[] =>
  events.flatMap((event) =>
    event.kind === 'effectStart' &&
    isOf(stay, event.who) &&
    effectId('move', event.effect.name) === 'mimic' &&
    event.detail !== undefined
      ? [gen5Move(event.detail)]
      : [],
  )

/** What the known moves are read from: the log, and the event they are read up to. */
type KnownScene = Pick<ShownScene, 'script' | 'at'>

/** Whether the team of `who` holds a Pokémon with Illusion. */
const mayPose = ({ script }: Pick<ShownScene, 'script'>, who: PokemonRef): boolean =>
  script.teams[who.side].some(({ species }) => canPose(species))

/** The moves that `who` certainly knows by the log up to the event at `at`, by number, the ones its
 * Imprison `stopped` among them. */
export function knownMoves(
  scene: KnownScene,
  who: PokemonRef,
  stopped: readonly number[],
): number[] {
  const { script, at } = scene
  const { teams } = script
  const stay = stayOf(script.events, at + 1, who)
  const events = mayPose(scene, who) ? stay.events : script.events.slice(0, at + 1)
  const taken = mimicked(events, stay)
  const isPassing = (event: ScriptEvent) =>
    event.kind === 'move' &&
    (REPLACED.has(effectId('move', event.move)) || taken.includes(gen5Move(event.move)))
  const own = events.filter((event, i) => !isPassing(event) && !stopsCall(events, i))
  const { sets } = revealedSets({ teams, events: own })
  const names = stay.names.flatMap(({ side, index }) => sets[side][index]?.moves ?? [])
  return [...new Set([...names.map((name) => gen5Move(name)), ...stopped])].filter(
    (move) => !taken.includes(move),
  )
}

/** SC_OP_UPDATE_MOVE for each slot of `held`, the client's moves of `monId`, that must change for
 * it to hold `known`; `held` follows. */
function updates(monId: number, held: (number | undefined)[], known: readonly number[]) {
  const empty = gen5Move(NO_MOVE)
  const commands: ServerCommand[] = []
  const write = (slot: number, move: number) => {
    held[slot] = move
    const args = [monId, slot, NO_CAP, BOTH_COPIES, move]
    commands.push({ command: 'SC_OP_UPDATE_MOVE', args })
  }
  const isFree = (slot: number) => !known.includes(held[slot] ?? empty)
  const left = known.filter((move) => !held.includes(move))
  for (const slot of [0, 1, 2, 3].filter(isFree)) {
    const move = left.shift() ?? empty
    if (move !== (held[slot] ?? empty)) write(slot, move)
  }
  return commands
}

/** The foe whose Imprison stopped the player's move by `event`: the one foe that seals, unless its
 * moves are not the ones the client holds. With two, the log does not say whose move it is. */
function stopperOf({ state }: ShownScene, event: ScriptEvent): PokemonRef | undefined {
  if (event.kind !== 'cant' || event.who.side !== 'near') return undefined
  if (effectId('move', event.reason.name) !== 'imprison') return undefined
  const sealed = state.seals.logged()
  const [foe, another] = state
    .standing()
    .filter(({ ref, monId }) => ref.side === 'far' && sealed.includes(monId))
  return foe !== undefined && another === undefined ? foe.ref : undefined
}

/** The foe that `event` shows a move of, or whose Imprison it starts. */
function shownBy(scene: ShownScene, event: ScriptEvent): PokemonRef | undefined {
  const stopper = stopperOf(scene, event)
  if (stopper !== undefined) return stopper
  const who = event.kind === 'move' ? event.user : undefined
  const own = who ?? (event.kind === 'cant' || isSeal(event) ? event.who : undefined)
  return own?.side === 'far' ? own : undefined
}

/** The player's move that `event` stopped, which the foe that seals knows. */
const stoppedBy = (event: ScriptEvent): number[] =>
  event.kind === 'cant' && event.who.side === 'near' && event.move !== undefined
    ? [gen5Move(event.move)]
    : []

/** SC_OP_UPDATE_MOVE for the moves that `event` shows of a foe whose Imprison stands or starts. */
function shownMoves(scene: ShownScene, event: ScriptEvent): ServerCommand[] {
  const foe = shownBy(scene, event)
  const { inPlace, seals } = scene.state
  if (foe === undefined) return []
  const { monId = NaN } = inPlace(foe) ?? {}
  const copy = scene.copies?.get(monId)
  if (copy === undefined) return []
  if (isSeal(event)) {
    if (seals.isCopy(monId)) return []
    if (mayPose(scene, foe)) copy.stopped = []
  } else if (!seals.has(monId)) return []
  copy.stopped = [...copy.stopped, ...stoppedBy(event)]
  return updates(monId, copy.slots, knownMoves(scene, foe, copy.stopped))
}

/** What an event changes of the seals in the client, after its own commands: a user of Imprison
 * that transforms seals no longer, and one of the foe's takes the moves the log has shown. */
export function sealChanges(scene: ShownScene, event: ScriptEvent): ServerCommand[] {
  if (event.kind !== 'transform') return shownMoves(scene, event)
  const monId = scene.state.inPlace(event.who)?.monId
  return monId !== undefined && scene.state.seals.has(monId) ? [unsealed(monId)] : []
}
