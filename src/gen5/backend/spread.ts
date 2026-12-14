// The server's sequences of a spread move (#167, plan D4), in the order pokebw2's
// src/battle/btl_server_flow.c puts them into the queue. ServerControl_ExecuteMove first takes
// targets out, each with its own line: a type immunity, an ability or a protection that takes the
// move in (absorb.ts, move-effects.ts), a miss; those lines play at their own events.
// ServerControl_DamageAllTargets then reserves SC_MOVE_ANIM, which names no target position for a
// move that can hit more than one (BattleMoveEffectState_SetTargets puts BTL_POS_NONE), and runs
// ServerControl_DamageList for the user's allies first and its foes after. Each group gets
// ServerDisplay_Damage's HP drops and one SC_DAMAGE_PLURAL with each target's mon ID, then the
// effectiveness and the critical hit's lines, which name each Pokémon when more than one target
// is left (`multipleTargets`). The log's first hit writes all of it; the other hits write nothing
// and show their lines in its block, and the follow-ups (drops, drains, faints) play at their own
// events. With no target left the animation stays empty. Pure: every number of the game comes in
// from build/gen5/bw2.json.
import type { Hit, ScriptEvent } from '../../script/events.ts'
import type { PokemonRef } from '../../script/types.ts'
import type { ServerCommand } from '../server-cmd.ts'
import type { Action } from './blocks.ts'
import { GEN5_DOUBLES_LINES, NOT_VERY_EFFECTIVE_ON, SUPER_EFFECTIVE_ON } from './doubles-lines.ts'
import { besideHit } from './hit-items.ts'
import { type HitScene, hitCommands, hitLines, hpOp, type PlayedMove, sameRef } from './hits.ts'
import { type Gen5Line, GEN5_LINES, lineId } from './lines.ts'
import { gen5 } from './names.ts'
import type { EventOf } from './rules.ts'
import { isSubstitute } from './substitute.ts'

/** A spread move as it plays: its move event, its hits in log order (the first damage with no
 * cause of each Pokémon its `[spread]` list names), and its animation's look and the position
 * that names no target. */
export interface SpreadPlay {
  readonly move: EventOf<'move'>
  readonly hits: readonly EventOf<'damage'>[]
  readonly look: number
  readonly posNone: number
}

/** The move that opens `action`, when it is a spread move. */
function spreadMove(action: Action): EventOf<'move'> | undefined {
  const [first] = action
  return first?.kind === 'move' && first.spread !== undefined ? first : undefined
}

/** Whether `move` aims at `ref`: a spread move at every Pokémon but its user, at the user's foes
 * alone for a move @pkmn's Gen 5 data gives the target `allAdjacentFoes`; any other move at its
 * target, when that is not its user. */
export function aimsAt(move: EventOf<'move'>, ref: PokemonRef): boolean {
  if (sameRef(ref, move.user)) return false
  if (move.spread === undefined) return sameRef(ref, move.target)
  return gen5.moves.get(move.move)?.target !== 'allAdjacentFoes' || ref.side !== move.user.side
}

/** The spread move of `action` as it plays, or undefined where its move is no spread move. */
export function spreadOf(
  action: Action,
  anim: { readonly look: number; readonly posNone: number },
): SpreadPlay | undefined {
  const move = spreadMove(action)
  if (move === undefined) return undefined
  const listed = move.spread ?? []
  const hits: EventOf<'damage'>[] = []
  for (const event of action) {
    if (event.kind !== 'damage' || event.cause !== undefined) continue
    const first = !hits.some((hit) => sameRef(hit.who, event.who))
    if (first && listed.some((ref) => sameRef(ref, event.who))) hits.push(event)
  }
  return { move, hits, ...anim }
}

/** Whether the spread move of `action` hits a doll, which ServerControl_DamageListCore hits first
 * through ServerControl_DamageSubstitute: a sequence the spread does not play yet. */
export function hitsDoll(action: Action): boolean {
  const move = spreadMove(action)
  if (move === undefined) return false
  return action.some(
    (event) =>
      (event.kind === 'effectActivate' || event.kind === 'effectEnd') &&
      isSubstitute(event.effect) &&
      event.who !== undefined &&
      aimsAt(move, event.who),
  )
}

/** The log lines the first hit of `play` shows besides its own: the other hits'. */
export function spreadShows(play: SpreadPlay | undefined, event: ScriptEvent): number[] {
  const [first, ...others] = play?.hits ?? []
  return event === first ? others.map((hit) => hit.line) : []
}

/** A hit with the mon ID of the Pokémon it hits. */
interface Placed {
  readonly hit: EventOf<'damage'>
  readonly monId: number
}

const said = (scene: HitScene, line: Gen5Line, args: number[]): ServerCommand => ({
  command: 'SC_MSG_SET',
  message: lineId(scene.numbers.text, line),
  args,
})

/** ServerDisplay_Damage's kind of the group's flash, which picks the hit sound: super where a hit
 * is super effective, else resisted where one is resisted. */
function kindOf(group: readonly Placed[]): 'super' | 'resisted' | 'plain' {
  const kinds = group.map(({ hit }) => hit.effectiveness)
  if (kinds.includes('super')) return 'super'
  return kinds.includes('resisted') ? 'resisted' : 'plain'
}

/** The lines of a group when more than one target is left: one set line that names the Pokémon of
 * each effectiveness (ServerDisplay_EffectivenessMessageMulti), then one per critical hit
 * (ServerDisplay_CriticalHitMessage). */
function namedLines(scene: HitScene, group: readonly Placed[]): ServerCommand[] {
  const named = (lines: readonly Gen5Line[], effectiveness: Hit['effectiveness']) => {
    const monIds = group.filter(({ hit }) => hit.effectiveness === effectiveness)
    const line = lines[monIds.length - 1]
    return line === undefined
      ? []
      : [
          said(
            scene,
            line,
            monIds.map(({ monId }) => monId),
          ),
        ]
  }
  const crits = group.filter(({ hit }) => hit.crit === true)
  return [
    ...named(SUPER_EFFECTIVE_ON, 'super'),
    ...named(NOT_VERY_EFFECTIVE_ON, 'resisted'),
    ...crits.map(({ monId }) => said(scene, GEN5_DOUBLES_LINES.criticalOn, [monId])),
  ]
}

/** ServerControl_DamageListCore for one group: what weakens its hits, the HP drops, one flash with
 * each mon ID, then the lines, the standard ones of a single hit where the spread has one target
 * left, and what its Pokémon endure their hits by (hit-items.ts, #202). */
function groupCommands(
  scene: HitScene,
  move: PlayedMove,
  group: readonly Placed[],
  multiple: boolean,
): ServerCommand[] {
  const [one] = group
  if (one === undefined) return []
  const flash: ServerCommand = {
    command: 'SC_DAMAGE_PLURAL',
    args: [group.length, scene.numbers.flow.damageKinds[kindOf(group)], move.move],
    bytes: group.map(({ monId }) => monId),
  }
  const lines = multiple ? namedLines(scene, group) : hitLines(scene.numbers.text, one.hit)
  const beside = group.map(({ hit }) => besideHit(scene, hit))
  return [
    ...beside.flatMap(({ before }) => before),
    ...group.flatMap(({ hit }) => hpOp(scene, hit.who, hit.hp)),
    flash,
    ...lines,
    ...beside.flatMap(({ after }) => after),
  ]
}

/** The first hit writes the animation and both groups, the user's allies first; the other hits
 * write nothing, and a damage that is no hit of the spread has no sequence here. */
function spreadHit(scene: HitScene, event: EventOf<'damage'>, move: PlayedMove, play: SpreadPlay) {
  if (!play.hits.includes(event)) return undefined
  if (event !== play.hits[0]) return []
  const placed = play.hits.map((hit) => ({
    hit,
    monId: scene.state.placed(hit.who, hit.line).monId,
  }))
  const { side } = play.move.user
  const multiple = placed.length > 1
  const anim = [move.user.pos, play.posNone, move.move, play.look]
  return [
    { command: 'SC_MOVE_ANIM', args: anim },
    ...groupCommands(
      scene,
      move,
      placed.filter(({ hit }) => hit.who.side === side),
      multiple,
    ),
    ...groupCommands(
      scene,
      move,
      placed.filter(({ hit }) => hit.who.side !== side),
      multiple,
    ),
  ]
}

/** The line of a Pokémon the spread aims at and the server takes out: ServerDisplay_MoveAvoided's
 * or ServerDisplay_DoesntAffect's, which name it. */
function removal(scene: HitScene, play: SpreadPlay, who: PokemonRef | undefined, line: Gen5Line) {
  const held = who && aimsAt(play.move, who) ? scene.state.inPlace(who) : undefined
  return held && [said(scene, line, [held.monId])]
}

/** The commands of an event of a spread move's action: its hits and the lines of the Pokémon it
 * takes out here, any other event's as hits.ts gives them; an action of any other move goes to
 * hits.ts whole. */
export function spreadCommands(scene: HitScene, event: ScriptEvent): ServerCommand[] | undefined {
  const { move } = scene
  const play = move?.spread
  if (move === undefined || play === undefined) return hitCommands(scene, event)
  if (event.kind === 'damage') return spreadHit(scene, event, move, play)
  if (event.kind === 'miss') return removal(scene, play, event.target, GEN5_LINES.avoided)
  if (event.kind === 'immune') return removal(scene, play, event.who, GEN5_LINES.doesNotAffect)
  return hitCommands(scene, event)
}
