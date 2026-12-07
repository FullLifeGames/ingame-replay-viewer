// The terrains' backgrounds (#146, D7). The game keeps a terrain's background while the terrain
// lasts (`B_TERRAIN_BG_CHANGE` in `include/config/battle.h`): `LoadDefaultBg` draws the background
// of `gFieldTimers.terrain` after every animation, and `B_ANIM_RESTORE_BG` fades to it. TERRAIN
// sets that state where the game sets it, before anything the game plays of the terrain:
// `TryChangeBattleTerrain` before a Surge's script and a Max Move's, and `setterrain` before
// `attackanimation` in a terrain move's `BattleScript_EffectTerrain`. After the terrain's line the
// fade plays as an ANIM. A terrain's end clears the state before its line, as `HandleEndTurn` does
// before `BattleScript_TerrainEnds` runs, and fades back after it.
import type { TerrainName } from '@pkmn/client'
import { Dex, toID } from '@pkmn/dex'

import type { ScriptEvent } from '../../script/events'
import type { Effect } from '../../script/types'
import type { BattlerPosition } from '../stream/format'
import type { Terrain } from '../stream/instructions'
import type { Context, EventOf } from './context'
import { eventsOfMove } from './move-events'

/** @pkmn's id of a terrain, the `terrain` of the move that sets it: `electricterrain`. */
type TerrainId = `${Lowercase<TerrainName>}terrain`

const TERRAINS: Readonly<Record<TerrainId, Terrain>> = {
  electricterrain: 'electric',
  grassyterrain: 'grassy',
  mistyterrain: 'misty',
  psychicterrain: 'psychic',
}

const isTerrainId = (id: string): id is TerrainId => Object.hasOwn(TERRAINS, id)

/** The stream's terrain of a field condition, by @pkmn's move of its name; none for another. */
export function terrainOf({ name }: Effect): Terrain | undefined {
  const id: string | undefined = Dex.moves.get(name).terrain
  return id !== undefined && isTerrainId(id) ? TERRAINS[id] : undefined
}

type FieldCondition = EventOf<'fieldStart' | 'fieldEnd'>

/** Whether `start` is the terrain that `move` itself sets: Electric Terrain's, not Max Lightning's. */
const setBy = (move: EventOf<'move'>, start: FieldCondition) =>
  start.cause === undefined && Dex.moves.get(move.move).terrain === toID(start.condition.name)

/** The terrain start among `events` that the move sets itself. */
const startOf = (move: EventOf<'move'>, events: readonly ScriptEvent[]) =>
  events.find((event): event is FieldCondition => event.kind === 'fieldStart' && setBy(move, event))

/**
 * A terrain move sets its terrain before its "used" line's animation plays: the TERRAIN goes
 * before the MOVE, among the move's own events (`eventsOfMove`).
 */
export function setTerrainOfMove(
  move: EventOf<'move'>,
  events: readonly ScriptEvent[],
  ctx: Context,
): void {
  const start = startOf(move, events)
  const terrain = start && terrainOf(start.condition)
  if (terrain !== undefined) ctx.emit(move.line, { op: 'terrain', terrain })
}

/** Whether the terrain start in hand is one its own move set already (`setTerrainOfMove`). */
function setByItsMove(start: FieldCondition, ctx: Context): boolean {
  const at = ctx.script.events.findLastIndex(
    (event, index) => index < ctx.at && event.kind === 'move',
  )
  const move = ctx.script.events[at]
  return move?.kind === 'move' && startOf(move, eventsOfMove(ctx.script, move, at + 1)) === start
}

/**
 * The TERRAIN of a terrain's start, before its Surge's PAUSE and pop-up: the walk calls it before
 * each event's pop-up. A terrain its own move set took its TERRAIN before the MOVE.
 */
export function setTerrainFirst(event: ScriptEvent, ctx: Context): void {
  if (event.kind !== 'fieldStart') return
  const terrain = terrainOf(event.condition)
  if (terrain === undefined || setByItsMove(event, ctx)) return
  ctx.emit(event.line, { op: 'terrain', terrain })
}

/** A terrain's end clears the terrain before its line. */
export function clearTerrain(event: FieldCondition, ctx: Context): void {
  if (terrainOf(event.condition) !== undefined) {
    ctx.emit(event.line, { op: 'terrain', terrain: 'none' })
  }
}

/**
 * Where the fade plays: at the Pokémon whose ability or move set the terrain, as the game's
 * `BS_SCRIPTING` and `BS_ATTACKER`, while it is out; else where a whole field's animation plays.
 */
function fadeAt(event: FieldCondition, ctx: Context): BattlerPosition {
  const byMove = event.kind === 'fieldStart' && event.cause === undefined
  const setter = event.source ?? (byMove ? ctx.mover : undefined)
  return (setter && ctx.active.find(setter)) ?? ctx.active.fieldPosition()
}

/** After a terrain's line: the fade to its background as it starts, or back as it ends. */
export function fadeBackground(event: FieldCondition, ctx: Context): void {
  if (terrainOf(event.condition) === undefined) return
  ctx.emit(event.line, { op: 'anim', side: fadeAt(event, ctx), anim: 'restoreBg' })
}
