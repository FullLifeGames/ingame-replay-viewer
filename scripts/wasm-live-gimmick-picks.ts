// The near side's picks in a module run of the gimmicks (scripts/wasm-live.ts, #252): every gimmick
// that the menu offers and the run still lacks, the Z view opened and left once, a switch to the
// Pokémon that holds what the run lacks, and else a move or a switch by chance. A single and a double
// pick by the same rules; a double says which picks its game's cursor can reach.
import { Dex, toID } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'

import { type Gimmick, offerOf, placeReason, type PlacePick } from '../src/live/answer.ts'
import { movePicks, placePicks } from '../src/live/draw.ts'

/** How often a plain turn switches, and how often a holder of a lacking gimmick is sent in. */
const SWITCH_SHARE = 0.15
const STEER_SHARE = 0.7

/** What a run of the gimmicks can lack. */
export type GimmickScene =
  | 'mega'
  | 'ultra'
  /** A Z-Move of an attack, and one behind a status move. */
  | 'zAttack'
  | 'zStatus'
  /** The Z view opened and left with B. */
  | 'zOut'
  | 'tera'
  | 'dynamax'
  | 'secondTurn'
  | 'thirdTurn'
  | 'gmaxMove'
  /** Both places of a double take a gimmick in one turn. */
  | 'bothPlaces'

export interface Lacking {
  /** Whether the run counts `scene` and has none yet. */
  wants(scene: GimmickScene): boolean
  /** The species that a run Dynamaxes, which it sends in. */
  readonly holder?: string | undefined
}

/** A menu: the request, the place it asks, the picks before it, and what the cursor reaches. */
export interface GimmickMenu {
  readonly request: Protocol.MoveRequest
  readonly place: number
  readonly picks: readonly PlacePick[]
  readonly reachable: (pick: PlacePick) => boolean
}

export interface GimmickPick {
  readonly pick: Exclude<PlacePick, { kind: 'pass' }>
  /** The move place whose Z view the keys open and leave first. */
  readonly out?: number
}

type Chosen = GimmickPick['pick']
type Member = Protocol.Request.Pokemon

const open = (menu: GimmickMenu, picks: readonly PlacePick[]): Chosen[] =>
  picks.filter(
    (pick): pick is Chosen =>
      pick.kind !== 'pass' &&
      placeReason(menu.request, [...menu.picks, pick], menu.place) === undefined &&
      menu.reachable(pick),
  )

const movesOf = (menu: GimmickMenu, gimmick?: Gimmick): Chosen[] =>
  open(
    menu,
    [0, 1, 2, 3].flatMap((slot) => movePicks(menu.request, menu.place, slot, gimmick)),
  )

const switchesOf = (menu: GimmickMenu): Chosen[] =>
  open(menu, placePicks(menu.request, menu.place)).filter(({ kind }) => kind === 'switch')

function draw<T>(list: readonly T[], random: () => number): T {
  const drawn = list[Math.floor(random() * list.length)]
  if (drawn === undefined) throw new Error('the menu has no pick')
  return drawn
}

/** The Z scene that a move of this name gives. */
export const zScene = (move: string): 'zAttack' | 'zStatus' =>
  Dex.moves.get(move).category === 'Status' ? 'zStatus' : 'zAttack'

/** Whether the request's Max Move at `slot` is a G-Max Move. */
export const isGmax = (
  shown: Protocol.Request.ActivePokemon | null | undefined,
  slot: number,
): boolean => shown?.maxMoves?.[slot]?.id.startsWith('gmax') === true

/** Whether the member holds a Z-Crystal that gives a Z-Move the run lacks. */
function lackingZ({ item, moves }: Member, lacking: Lacking): boolean {
  const { zMove, zMoveFrom, zMoveType } = Dex.items.get(item)
  if (!zMove) return false
  return moves.some((id) => {
    const move = Dex.moves.get(id)
    const fits = zMoveFrom ? toID(zMoveFrom) === move.id : move.type === zMoveType
    return fits && lacking.wants(zScene(id))
  })
}

/** Whether the member holds something that the run lacks. */
function holds(member: Member, lacking: Lacking): boolean {
  const item = Dex.items.get(member.item)
  if (item.megaStone) return lacking.wants('mega')
  if (item.id === 'ultranecroziumz') return lacking.wants('ultra') || lackingZ(member, lacking)
  const species = Dex.species.get(member.speciesForme).name
  if (species === lacking.holder) return lacking.wants('dynamax')
  return lackingZ(member, lacking)
}

/** The Z view opened and left, then the Z-Move of a kind the run lacks. */
function zTurn(menu: GimmickMenu, lacking: Lacking, random: () => number) {
  const zMoves = movesOf(menu, 'zmove')
  const [first] = zMoves
  if (first?.kind !== 'move') return undefined
  if (lacking.wants('zOut')) return { pick: draw(movesOf(menu), random), out: first.slot }
  const shown = menu.request.active[menu.place]
  const fit = zMoves.filter((pick) => lacking.wants(zScene(shown?.moves[pick.slot]?.id ?? '')))
  return fit.length === 0 ? undefined : { pick: draw(fit, random) }
}

/** The moves that are G-Max Moves first, while the run lacks one. */
function preferGmax(menu: GimmickMenu, moves: Chosen[], lacking: Lacking): Chosen[] {
  if (!lacking.wants('gmaxMove')) return moves
  const shown = menu.request.active[menu.place]
  const gmax = moves.filter((pick) => pick.kind === 'move' && isGmax(shown, pick.slot))
  return gmax.length === 0 ? moves : gmax
}

/** The turn with the gimmick on offer, if the run takes it. A Dynamax waits for the Gigantamax. */
function gimmickTurn(menu: GimmickMenu, lacking: Lacking, random: () => number) {
  const offer = offerOf(menu.request, menu.place, menu.picks)
  if (offer === undefined) return undefined
  if (offer === 'zmove') return zTurn(menu, lacking, random)
  if (offer === 'max' && !menu.request.active[menu.place]?.canGigantamax) return undefined
  const moves = movesOf(menu, offer)
  if (moves.length === 0) return undefined
  return { pick: draw(preferGmax(menu, moves, lacking), random) }
}

/** A turn without a gimmick: a holder of what the run lacks comes in or stays; else chance. */
function plainTurn(menu: GimmickMenu, lacking: Lacking, random: () => number): GimmickPick {
  const team = menu.request.side.pokemon
  const [moves, switches] = [movesOf(menu), switchesOf(menu)]
  const active = team[menu.place]
  const stays = active !== undefined && holds(active, lacking)
  const holders = switches.filter((pick) => {
    const member = pick.kind === 'switch' ? team[pick.slot] : undefined
    return member !== undefined && holds(member, lacking)
  })
  if (!stays && holders.length > 0 && random() < STEER_SHARE) {
    return { pick: draw(holders, random) }
  }
  const leaves = moves.length === 0 || (!stays && switches.length > 0 && random() < SWITCH_SHARE)
  return { pick: draw(leaves ? switches : moves, random) }
}

/** The pick at `menu`. A Dynamaxed Pokémon stays in, and its moves are Max Moves by themselves. */
export function gimmickPick(
  menu: GimmickMenu,
  lacking: Lacking,
  random: () => number,
): GimmickPick {
  const shown = menu.request.active[menu.place]
  if (shown?.maxMoves !== undefined && shown.canDynamax !== true) {
    return { pick: draw(preferGmax(menu, movesOf(menu), lacking), random) }
  }
  return gimmickTurn(menu, lacking, random) ?? plainTurn(menu, lacking, random)
}
