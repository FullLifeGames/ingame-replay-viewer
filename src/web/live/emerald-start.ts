// The start of a live battle in Emerald on the page (#193): the first part of the live stream, at
// the player's first request for a move. Before it, the page refuses by name what live play in
// Emerald does not hold: a battle that is not a Gen 9 battle with Team Preview. The battle script
// refuses a game type but singles and doubles. `beginLive` refuses a log past turn 1 and a double in
// which a side leads one Pokémon. A player may bring part of the team: the party holds the brought
// Pokémon alone.
import { beginLive, type LivePart } from '../../gen3/live'
import { LiveScripts } from '../../gen3/live-script'
import type { LiveBattle } from '../../live/battle'
import type { BattleScript } from '../../script/events'

/** The generation whose battles Emerald plays live. */
export const LIVE_GEN = 9

/** Why Emerald does not play a battle live. */
export type EmeraldRefusal =
  { readonly kind: 'gen'; readonly gen: number } | { readonly kind: 'preview' }

/** A battle Emerald does not play live, before the game starts. */
export class EmeraldRefusalError extends Error {
  override name = 'EmeraldRefusalError'
  readonly refusal: EmeraldRefusal

  constructor(refusal: EmeraldRefusal) {
    super(`Emerald does not play this battle live: ${refusal.kind}`)
    this.refusal = refusal
  }
}

function refusalOf({ gen, preview }: BattleScript): EmeraldRefusal | undefined {
  if (gen !== LIVE_GEN) return { kind: 'gen', gen }
  return preview === undefined ? { kind: 'preview' } : undefined
}

export interface Starter {
  /** A start without the page's refusals, for the module's runs of other generations (#252). */
  readonly start?: (battle: LiveBattle) => LivePart | undefined
}

/** The first part of the live stream, or nothing while the player has no request for a move yet.
 * Throws by name on a battle Emerald does not play live. */
export function startLive(battle: LiveBattle): LivePart | undefined {
  const { request } = battle
  const script = new LiveScripts().at(battle)
  if (request?.requestType !== 'move' || script === undefined) return undefined
  const refusal = refusalOf(script)
  if (refusal !== undefined) throw new EmeraldRefusalError(refusal)
  return beginLive(script, request)
}
