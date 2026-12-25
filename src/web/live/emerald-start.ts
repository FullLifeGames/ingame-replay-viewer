// The start of a live battle in Emerald on the page (#193): the first part of the live stream, at
// the player's first request for a move. Before it, the page refuses by name what live play in
// Emerald does not hold: a battle that is not a Gen 9 battle with Team Preview, one that the player
// brings part of the team to, and a member of the player's team with Illusion, whose disguise the
// log names in its place. The ability decides, as the request gives it, so no Pokémon is listed
// here. `buildBattleScript` refuses a game type but singles and doubles. `beginLive` refuses a log
// past turn 1 and a double in which a side leads one Pokémon.
import { Dex } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'

import { beginLive, type LivePart } from '../../gen3/live'
import type { LiveBattle } from '../../live/battle'
import { buildBattleScript } from '../../script/build'
import type { BattleScript } from '../../script/events'

/** The generation whose battles Emerald plays live. */
export const LIVE_GEN = 9

/** Why Emerald does not play a battle live. */
export type EmeraldRefusal =
  | { readonly kind: 'gen'; readonly gen: number }
  | { readonly kind: 'preview' }
  /** The player left some of the team at Team Preview. The party would hold an empty slot for each,
   * and the game counts its party up to the first empty slot. */
  | { readonly kind: 'part'; readonly brought: number; readonly shown: number }
  /** A member of the player's team has Illusion. */
  | { readonly kind: 'illusion'; readonly name: string }

/** A battle Emerald does not play live, before the game starts. */
export class EmeraldRefusalError extends Error {
  override name = 'EmeraldRefusalError'
  readonly refusal: EmeraldRefusal

  constructor(refusal: EmeraldRefusal) {
    super(`Emerald does not play this battle live: ${refusal.kind}`)
    this.refusal = refusal
  }
}

const ILLUSION = 'Illusion'

function refusalOf(
  { gen, preview, teams }: BattleScript,
  { side }: Protocol.MoveRequest,
): EmeraldRefusal | undefined {
  if (gen !== LIVE_GEN) return { kind: 'gen', gen }
  if (preview === undefined) return { kind: 'preview' }
  const [brought, shown] = [side.pokemon.length, teams.near.length]
  if (brought < shown) return { kind: 'part', brought, shown }
  const fox = side.pokemon.find(
    ({ baseAbility }) => Dex.abilities.get(baseAbility).name === ILLUSION,
  )
  return fox === undefined ? undefined : { kind: 'illusion', name: fox.name }
}

/** The first part of the live stream, or nothing while the player has no request for a move yet.
 * Throws by name on a battle Emerald does not play live. */
export function startLive({ log, player, request }: LiveBattle): LivePart | undefined {
  if (request?.requestType !== 'move') return undefined
  const script = buildBattleScript(log, player)
  const refusal = refusalOf(script, request)
  if (refusal !== undefined) throw new EmeraldRefusalError(refusal)
  return beginLive(script, request)
}
