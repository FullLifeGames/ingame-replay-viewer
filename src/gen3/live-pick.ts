// The player's pick in Emerald's menus as a pick of Showdown's request (#192, D12, D13). The
// stream's party slot is the team index and never moves; Showdown's request moves each incoming
// Pokémon to the front. CHOOSE's `order` (the follower's `followOrder`) gives the row of the list
// for each slot, and the request's member at that row must hold the picked slot's base species, or
// the battle stops by name.
import { Dex } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'

import type { PlayerPick } from '../live/answer'
import type { TeamMember } from '../script/types'
import { Gen3Error } from './errors'
import { LiveStopError } from './live-stop'

/** What the player picked in the game: a move place of the action menu, or a party slot (a team
 * index) in the list. */
export type GamePick =
  | { readonly kind: 'move'; readonly place: number }
  | { readonly kind: 'switch'; readonly slot: number }

/** The player's party as the game holds it. */
export interface GameParty {
  /** The base species of each team index. */
  readonly species: readonly string[]
  /** The team index at each row of the list now: `followOrder`. */
  readonly order: readonly number[]
}

const baseOf = (name: string): string => Dex.species.get(name).baseSpecies

/** The team indexes of the request's members, in the request's order, matched by base species in
 * team order. Throws on a member the team lacks. */
export function startOrder(
  team: readonly Pick<TeamMember, 'species'>[],
  request: Protocol.Request,
) {
  const left: (string | undefined)[] = team.map(({ species }) => baseOf(species))
  return (request.side?.pokemon ?? []).map(({ speciesForme }) => {
    const index = left.indexOf(baseOf(speciesForme))
    if (index === -1) throw new Gen3Error(`the team holds no ${speciesForme}`)
    left[index] = undefined
    return index
  })
}

/** The pick of the request that the game's pick stands for. Throws a `LiveStopError` when the
 * request's member at the slot's row is another Pokémon than the game's. */
export function livePick(
  request: Protocol.Request,
  pick: GamePick,
  { species, order }: GameParty,
): PlayerPick {
  if (pick.kind === 'move') return { kind: 'move', slot: pick.place }
  const row = order.indexOf(pick.slot)
  const game = species[pick.slot] ?? `Pokémon ${String(pick.slot)}`
  const member = request.side?.pokemon[row]
  const showdown = member === undefined ? 'nobody' : baseOf(member.speciesForme)
  if (row === -1 || showdown !== game) throw new LiveStopError({ game, showdown })
  return { kind: 'switch', slot: row }
}
