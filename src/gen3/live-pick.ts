// The player's pick in Emerald's menus as a pick of Showdown's request (#192, D12, D13). The
// stream's party slot never moves: it counts the brought Pokémon in ascending team index
// (`live-slots.ts`). Showdown's request moves each incoming Pokémon to the front. CHOOSE's `order`
// (the follower's `followOrder`) gives the row of the list for each slot, and the request's member
// at that row must hold the picked slot's base species, or the battle stops by name. In a double
// the game names a target for every move, also for one that takes none, and `targetOf` turns it
// into Showdown's (#251).
import { Dex } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'

import { aimsAt, aimsAtAllyOnly, type Gimmick, type PlayerPick } from '../live/answer'
import type { BattleScript } from '../script/events'
import type { TeamMember } from '../script/types'
import { Gen3Error } from './errors'
import { type NearStart, placesOf } from './live-slots'
import { LiveStopError } from './live-stop'
import { POSITION } from './stream/format'

/** What the player picked in the game: a move place of the action menu, or a party slot in the
 * list. */
export type GamePick =
  | { readonly kind: 'move'; readonly place: number }
  | { readonly kind: 'switch'; readonly slot: number }

/** The player's party as the game holds it. */
export interface GameParty {
  /** The base species of each party slot. */
  readonly species: readonly string[]
  /** The party slot at each row of the list now: CHOOSE's `order`. */
  readonly order: readonly number[]
}

const baseOf = (name: string): string => Dex.species.get(name).baseSpecies

/** The list of a request, by the species of its members. */
interface Listing {
  readonly pokemon: readonly Pick<Protocol.Request.Pokemon, 'speciesForme'>[]
}

/** The team indexes of the request's members, in the request's order, matched by base species in
 * team order. Throws on a member the team lacks. */
export function startOrder(
  team: readonly Pick<TeamMember, 'species'>[],
  { side }: { readonly side?: Listing | undefined },
) {
  const left: (string | undefined)[] = team.map(({ species }) => baseOf(species))
  return (side?.pokemon ?? []).map(({ speciesForme }) => {
    const index = left.indexOf(baseOf(speciesForme))
    if (index === -1) throw new Gen3Error(`the team holds no ${speciesForme}`)
    left[index] = undefined
    return index
  })
}

/** The base species of each near party slot of `start`, by the log so far. */
export function partySpecies(start: NearStart, script: BattleScript): string[] {
  const { script: whole, places } = placesOf(start, script)
  return places.brought.map((index) => baseOf(whole.teams.near[index]?.species ?? ''))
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

/** How Showdown counts each position of the game's target pick: the foes 1 and 2, the player's own
 * places -1 and -2. */
const AIMED: ReadonlyMap<number, number> = new Map([
  [POSITION.near, -1],
  [POSITION.far, 1],
  [POSITION.nearRight, -2],
  [POSITION.farRight, 2],
])

/** A move of the request by its place, with the gimmick that its pick takes. */
type Aiming = number | { readonly slot: number; readonly gimmick?: Gimmick | undefined }

/** Whether a status Z-Move asks for a target that the game never asked for: its plain move takes
 * none in the request, so the game returned the user. Curse of a Pokémon that is no Ghost is the one
 * such move: the server aims it at the user again, whatever the target. */
function unasked(
  request: Protocol.MoveRequest,
  place: number,
  { slot, gimmick }: Exclude<Aiming, number>,
  picked: number | undefined,
): boolean {
  if (gimmick !== 'zmove' || picked !== -(place + 1)) return false
  if (aimsAt(request, place, slot).length > 0) return false
  const id = request.active[place]?.moves[slot]?.id ?? ''
  return Dex.moves.get(id).category === 'Status'
}

/**
 * The target Showdown's choice names for the `move` of the request's `place`, given the position
 * `picked` in the game (a `POSITION`). A Z-Move and a Max Move have targets of their own. Empty
 * where Showdown takes no target. Where it allows the ally alone, the ally, whatever the game
 * picked. `target` as the reason where Showdown does not take the picked one.
 */
export function targetOf(
  request: Protocol.MoveRequest,
  place: number,
  move: Aiming,
  picked: number,
): { target?: number } | { reason: 'target' } {
  const { slot, gimmick } = typeof move === 'number' ? { slot: move, gimmick: undefined } : move
  const aims = aimsAt(request, place, slot, gimmick)
  if (aims.length === 0) return {}
  const target = AIMED.get(picked)
  if (target !== undefined && aims.includes(target)) return { target }
  const allyOnly = aimsAtAllyOnly(request, place, slot, gimmick)
  if (allyOnly || unasked(request, place, { slot, gimmick }, target))
    return { target: aims[0] as number }
  return { reason: 'target' }
}
