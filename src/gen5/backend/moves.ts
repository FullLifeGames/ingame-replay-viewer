// What each action of a battle script writes into Black 2's battle (#107, #108, lane plans D5, D6,
// D11 and D1): a move sends its line and its animation, as ServerControl_Fight and
// ServerControl_ExecuteMove do, and each event after it plays by its rule (hits.ts). A switch-in
// after the leads plays its switch, drag or send-in (switches.ts) and moves the places; each faint
// plays the server's faint (faints.ts) and takes its Pokémon's HP to 0, and the end of Illusion's
// disguise keeps the game's Pokémon in place (battle-state.ts). Each effect plays by the module
// that copies its server function (effects.ts, #109); the turn's end opens with the hidden message
// window, and so does a turn whose first commands hold no line (turn-open.ts). An event that plays
// and names a Pokémon not in place fails by name. Each turn's end counts the client's conditions
// on (turn-check.ts, #202). A charge skip plays its charge and release (charge.ts, #110), and so
// does a release a turn after its charge turn (#159); an action with a called move, several hits, a
// charge turn the move spends or a look of its own waits whole, listed as unplayed. An event that
// prints gives its pages and the carrier (printed.ts, #118). Pure: every number of the game comes in
// from build/gen5/bw2.json.
import type { BattleScript, ScriptEvent } from '../../script/events.ts'
import type { PokemonRef } from '../../script/types.ts'
import type { EffectNumbers, FlowNumbers } from '../bw2-flow-numbers.ts'
import type { BattleNumbers, PkmNumbers, TextNumbers } from '../bw2-numbers.ts'
import { PLAIN_TURN } from '../moment.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { raiseShows } from './ability-raises.ts'
import { absorbs } from './absorb.ts'
import { battleState, type BattleState } from './battle-state.ts'
import { type Action, actionsOf, residualOf, type Written } from './blocks.ts'
import {
  chargeCommands,
  type ChargeSkip,
  chargeSkipOf,
  opensRelease,
  withUserShown,
} from './charge.ts'
import { effectCommands } from './effects.ts'
import { faintCommands } from './faints.ts'
import { isSafeguard } from './field.ts'
import { type Gen5Fallback, type HeldCause, unplayedFallbacks } from './fallbacks.ts'
import { type PlayedMove, silentBar } from './hits.ts'
import { multiHitOf } from './multi-hit.ts'
import { gen5, gen5Move, isHeldCall } from './names.ts'
import { inGen5Shape } from './older.ts'
import { illusionOver } from './own-illusion.ts'
import { printedCommand, type PrintNumbers, printedPages } from './printed.ts'
import { type EventOf, type Outcome, outcomesOf } from './rules.ts'
import type { PartyStart } from './slots.ts'
import { substituteShows } from './substitute.ts'
import { hitsDoll, spreadCommands, spreadOf, spreadShows } from './spread.ts'
import { steals } from './swap.ts'
import { curedAsItLeaves, switchOutShows } from './switch-out.ts'
import { switchCommands } from './switches.ts'
import { type TurnCounts, turnCounts, turnEnds } from './turn-check.ts'
import { turnOpening } from './turn-open.ts'

/** The numbers the writer takes. */
export interface WriteNumbers extends PrintNumbers {
  readonly text: TextNumbers
  readonly flow: FlowNumbers
  readonly effects: EffectNumbers
  readonly battle: Pick<BattleNumbers, 'single' | 'double' | 'posNone' | 'monIds' | 'constants'>
  readonly pkm: Pick<PkmNumbers, 'items'>
}

/** Each side's party in the game's order, by mon ID, after the event of log line `line`. */
export interface PartyOrders {
  readonly line: number
  readonly near: readonly number[]
  readonly far: readonly number[]
}

/** What a script writes: each action's commands by event, a fallback for each event whose rule
 * plays it but which does not play here, and the party orders after each event in replay order,
 * which a run compares with the game's (#108). */
export interface ScriptWrite {
  readonly actions: Written[][]
  readonly fallbacks: Gen5Fallback[]
  readonly orders: PartyOrders[]
}

/** What the writer carries through the script: the client's counts and the events that each turn's
 * check stands before (turn-check.ts); the turn the log began last, its last move, whether the
 * turn's end has hidden the message window and whether the turn's first commands are written follow
 * the events (`follow`). */
interface Scene {
  readonly state: BattleState
  readonly numbers: WriteNumbers
  readonly script: Pick<BattleScript, 'events'>
  readonly outcomes: ReadonlyMap<ScriptEvent, Outcome | undefined>
  readonly residual: (line: number) => boolean
  readonly fallbacks: Gen5Fallback[]
  readonly counts: TurnCounts
  readonly turnEnds: ReadonlySet<ScriptEvent>
  turn: number
  lastMove: EventOf<'move'> | undefined
  hidden: boolean
  opened: boolean
}

/** The Pokémon an event of a kind that plays names and the game must hold in place: a move's or
 * a miss's user and target (`targetOf`), every other kind's `who`, and a side's or the field's
 * event's `source` (`[of]`). A cure may name a Pokémon on the bench (Heal Bell's, #139), and its
 * sequence plays there too (#159). */
function refsOf(event: ScriptEvent, state: BattleState): PokemonRef[] {
  if (event.kind === 'cureStatus') return []
  if (event.kind === 'move' || event.kind === 'miss') {
    return event.target === undefined ? [event.user] : [event.user, state.targetOf(event.target)]
  }
  if ('who' in event) return [event.who]
  return 'source' in event ? [event.source] : []
}

/** Why an action waits whole, or undefined when it does not: several hits that multi-hit.ts does
 * not play (D11, #162), a move another effect called (names.ts; Pursuit on a switch and the turn a
 * move locked play, #141, and Sleep Talk's call, #162), or a charge turn or a look of its own that
 * is no charge skip (#141 names each). */
function heldCause(action: Action, charge: ChargeSkip | undefined): HeldCause | undefined {
  const kinds = new Set(action.map((event) => event.kind))
  const [first] = action
  if (kinds.has('hitCount') && multiHitOf(action) === undefined) return 'several hits'
  if (hitsDoll(action)) return 'a doll among the targets'
  if (first?.kind === 'move' && isHeldCall(first)) return 'a called move'
  if (charge !== undefined) return undefined
  if (kinds.has('prepare')) return 'a charge turn'
  return kinds.has('anim') ? 'a look alone' : undefined
}

/** An action as it plays: its move when that plays, its charge skip, and why it waits whole. */
interface Played {
  readonly action: Action
  readonly move: PlayedMove | undefined
  readonly charge: ChargeSkip | undefined
  readonly held?: HeldCause
}

/** `action` with the move that opens it, when that plays: no wait of the whole action. Its user
 * and target must stand in place; a charge skip's target is the one its release names, and a
 * spread move carries its hits (spread.ts). */
function playedOf(action: Action, state: BattleState, numbers: WriteNumbers): Played {
  const [first] = action
  const charge = chargeSkipOf(action)
  const held = heldCause(action, charge)
  if (held !== undefined) return { action, move: undefined, charge: undefined, held }
  if (first?.kind !== 'move') return { action, move: undefined, charge: undefined }
  const targetRef = state.targetOf(first.target ?? charge?.target ?? first.user)
  const user = state.placed(first.user, first.line)
  const target = state.placed(targetRef, first.line)
  const anim = { look: lookOf(action, numbers), posNone: numbers.battle.posNone }
  const spread = spreadOf(action, anim)
  const move = { user, target, targetRef, move: gen5Move(first.move), ...(spread && { spread }) }
  return { action, move, charge }
}

/** The kinds of event after a move that mean the server took its target out. */
const NO_TARGET_LEFT: ReadonlySet<ScriptEvent['kind']> = new Set(['miss', 'immune', 'fail'])

/** A block by Protect, Detect or another protection Gen 5 has: the moves @pkmn's Gen 5 data
 * marks as stalling moves. The script reads Showdown's `-activate|…|move: Protect` as a block,
 * and Detect's under Protect's name; Endure, the one other stalling move, blocks nothing. */
function isProtection(event: ScriptEvent): boolean {
  return (
    event.kind === 'block' &&
    event.effect.kind === 'move' &&
    gen5.moves.get(event.effect.name)?.stallingMove === true
  )
}

/** Whether `next`, the first event after a move, shows that the server took its one target out. */
const takenOut = (next: ScriptEvent | undefined): boolean =>
  next !== undefined && (NO_TARGET_LEFT.has(next.kind) || isProtection(next) || isSafeguard(next))

/** The look of a move's animation: the release's where the move ends its charge (charge.ts), Thief's
 * where it takes an item (swap.ts, #162), else the plain one. */
function lookOf(action: Action, { effects, flow }: WriteNumbers): number {
  if (opensRelease(action)) return flow.chargeRelease
  return steals(action) ? effects.stealLook : PLAIN_TURN
}

/** ServerControl_Fight's SC_MOVE_MSG, then the SC_MOVE_ANIM that ServerControl_ExecuteMove
 * reserves and ServerControl_PutMoveAnimation fills, with its look (`lookOf`). It stays empty for a
 * move with no animation, a multi-hit whose hits put their own (multi-hit.ts, #162), a miss, and a
 * move whose first event after it shows that the server took its one target out: a miss
 * (ServerControl_RemoveHiddenTargets, ServerControl_RemoveMissedTargets), an immunity
 * (ServerControl_CheckMoveEffectiveness), a protection's block or an ability that takes the move in
 * at ServerControl_RemoveNoEffectTargets' BTL_EVENT_CHECK_NO_EFFECT_3 (absorb.ts, #142), a status
 * that Safeguard keeps off (ServerControl_SimpleCondition, #162), or a failure (no target left). */
function moveCommands(action: Action, move: PlayedMove, numbers: WriteNumbers): ServerCommand[] {
  const [first, next] = action
  const message = { command: 'SC_MOVE_MSG', args: [move.user.monId, move.move] }
  // A spread move's animation comes with its first hit (spread.ts).
  if (move.spread !== undefined) return [message]
  const quiet =
    (first?.kind === 'move' &&
      (first.still === true ||
        multiHitOf(action) !== undefined ||
        first.miss === true ||
        absorbs(first, next, numbers.effects.noEffectAbilities))) ||
    takenOut(next)
  if (quiet) return [message]
  const args = [move.user.pos, move.target.pos, move.move, lookOf(action, numbers)]
  return [message, { command: 'SC_MOVE_ANIM', args }]
}

/** Where an event stands: its action as it plays, its index there and in the script's events. */
interface Place {
  readonly played: Played
  readonly index: number
  readonly at: number
}

/** The commands of a move, its charge skip (charge.ts), an effect or a hit (effects.ts, hits.ts),
 * or undefined. The effects come first: a Substitute's start wrote its HP drop, which no hit may
 * play again. */
function playedCommands(scene: Scene, { played, index, at }: Place, event: ScriptEvent) {
  const { action, move, charge } = played
  if (event.kind === 'move') {
    return move && moveCommands(action, move, scene.numbers)
  }
  if (event.kind === 'prepare' || event.kind === 'anim') {
    return move && charge && chargeCommands(scene, event, move, charge)
  }
  const effect = { ...scene, events: scene.script.events, action, index, at }
  return (
    effectCommands(effect, event) ??
    spreadCommands({ state: scene.state, numbers: scene.numbers, move }, event)
  )
}

/** The commands of one event; an unplayed fallback for an event whose rule plays it but which
 * does not (lane plan D13, #110 D8). */
function eventCommands(scene: Scene, place: Place, event: ScriptEvent): ServerCommand[] {
  const hits = { state: scene.state, numbers: scene.numbers, move: place.played.move }
  const as = scene.outcomes.get(event)?.as
  if (as === 'illusion') return illusionOver(scene, event)
  if (as !== 'play') return silentBar(hits, event)
  if (event.kind === 'switchIn') {
    return switchCommands({ ...scene, events: scene.script.events, at: place.at }, event)
  }
  if (event.kind === 'faint') return faintCommands(scene, event)
  if (curedAsItLeaves(scene.script.events, place.at)) return []
  for (const ref of refsOf(event, scene.state)) scene.state.placed(ref, event.line)
  const commands = playedCommands(scene, place, event)
  if (commands !== undefined) return commands
  scene.fallbacks.push(
    ...unplayedFallbacks(event, place.played.held ?? 'no sequence', place.played.action),
  )
  return silentBar(hits, event)
}

/** `commands` of log line `line` with the window hidden first where the scene asks:
 * ServerControl_TurnCheck's SC_HIDE_MSG_WINDOW before the first commands of a turn's end (lane
 * plan D9), and the same before a turn's first commands when they hold no line (#142 D3). */
function withHides(scene: Scene, line: number, commands: ServerCommand[]): ServerCommand[] {
  if (commands.length === 0) return commands
  const { hideWindow } = scene.numbers.effects
  const ends = !scene.hidden && scene.residual(line)
  if (ends) scene.hidden = true
  const all = ends ? [{ command: 'SC_HIDE_MSG_WINDOW', args: [hideWindow] }, ...commands] : commands
  if (scene.opened) return all
  scene.opened = true
  return turnOpening(all, hideWindow)
}

/** The commands of one event (`eventCommands`) with the hides (`withHides`), after the check of the
 * turn that ended before it; the client's counts and the battle state follow them. */
function countedCommands(scene: Scene, place: Place, event: ScriptEvent): ServerCommand[] {
  const { counts, state, turnEnds } = scene
  const check = turnEnds.has(event) ? counts.check(state.standing()) : []
  const commands = withHides(scene, event.line, eventCommands(scene, place, event))
  const by = 'source' in event ? state.monIdOf(event.source) : undefined
  counts.follow(commands, by)
  state.sent(commands)
  return [...check, ...commands]
}

/** What one event writes: a printed event its pages and the carrier, else its commands, and a
 * Substitute's start shows its HP drop's line (D10). A faint whose SC_FAINT an event before it put
 * writes nothing and shows in its action's block (faints.ts, #202). */
function writtenOf(scene: Scene, place: Place, event: ScriptEvent): Written {
  const { line } = event
  const outcome = scene.outcomes.get(event)
  if (outcome?.as === 'print') {
    const { pages, fallbacks } = printedPages(outcome.text, line, scene.numbers)
    scene.fallbacks.push(...fallbacks)
    scene.opened = true
    return { line, commands: [printedCommand(scene.numbers)], pages }
  }
  const commands = countedCommands(scene, place, event)
  const { events } = scene.script
  if (event.kind === 'faint' && commands.length === 0) return { line, commands, shows: [line] }
  const shows = [
    ...substituteShows(events, place.at),
    ...raiseShows(events, place.at),
    ...switchOutShows(events, place.at),
    ...spreadShows(place.played.move?.spread, event),
  ]
  return shows.length > 0 && commands.length > 0 ? { line, commands, shows } : { line, commands }
}

/** The scene after `event`: a turn's number with the window not yet hidden and its first
 * commands not yet written, a move as the last one, and the battle state's own (`follow`). */
function follow(scene: Scene, event: ScriptEvent): void {
  if (event.kind === 'turn') {
    scene.turn = event.number
    scene.hidden = false
    scene.opened = false
  }
  if (event.kind === 'move') scene.lastMove = event
  scene.state.follow(event)
}

/** The commands of each action of `logged`, in replay order, from the battle's start, its parties
 * as `parties` start (a replay's by `partyOrder`, #177). */
export function writeScript(
  logged: Pick<BattleScript, 'teams' | 'events' | 'dropped' | 'preview' | 'doubles' | 'gen'>,
  numbers: WriteNumbers,
  parties?: PartyStart,
): ScriptWrite {
  // The lines only an older generation logs take Gen 5's shape first (older.ts, #139).
  const script = { ...logged, events: inGen5Shape(logged.events) }
  const outcomes = outcomesOf(script.events, parties?.illusions)
  const scene: Scene = {
    state: battleState(script, numbers.battle, parties),
    numbers,
    script,
    outcomes: new Map(script.events.map((event, i) => [event, outcomes[i]])),
    residual: residualOf(script.dropped),
    fallbacks: [],
    counts: turnCounts(numbers),
    turnEnds: turnEnds(script),
    turn: 0,
    lastMove: undefined,
    hidden: false,
    opened: true,
  }
  const { state } = scene
  const orders: PartyOrders[] = []
  // An event that prints amid an action plays after it (blocks.ts), so replay order can differ
  // from log order: each event's place is its own in the script.
  const places = new Map(script.events.map((event, at) => [event, at]))
  const actions = actionsOf(script).map((action) => {
    const played = playedOf(action, state, numbers)
    const all = action.map((event, index) => {
      const written = writtenOf(scene, { played, index, at: places.get(event) ?? -1 }, event)
      follow(scene, event)
      const { line } = event
      orders.push({ line, near: state.partyMonIds('near'), far: state.partyMonIds('far') })
      return written
    })
    return opensRelease(action) && played.move ? withUserShown(all, played.move) : all
  })
  return { actions, fallbacks: scene.fallbacks, orders }
}
