// The charge turns of the two-turn moves (#65): `charge-turns.json`, which `npm run gen3:tables`
// writes from the pinned `gMovesInfo` (`scripts/gen3-charge.ts`).
import turns from './charge-turns.json'
import { constantOf, readTable } from './lookup'
import moves from './moves.json'

interface ChargeTurn {
  /** The string of `battle_message.c` that the charge turn says. */
  readonly stringId: string
  /** Whether the charge plays its animation before its line. */
  readonly animationFirst: boolean
  /** Whether the charge hides its user until the hit (Fly, Dig, Dive, Bounce). */
  readonly semiInvulnerable: boolean
  /** Whether the charge lifts its target too, which stays hidden until the hit (Sky Drop). */
  readonly liftsTarget: boolean
}

const TURNS: Readonly<Partial<Record<string, ChargeTurn>>> = turns

/** The charge turn of a move by its @pkmn name; undefined where the expansion gives it none. */
export const chargeTurnOf = (move: string): ChargeTurn | undefined =>
  TURNS[constantOf('MOVE', move)]

const MOVES = readTable('moves', moves)

const BY_NUMBER: ReadonlyMap<number | undefined, ChargeTurn | undefined> = new Map(
  Object.entries(TURNS).map(([constant, turn]) => [MOVES.get(constant)?.number, turn]),
)

/** The charge turn of a move by the game's own number, which is all a stream holds (#217). */
export const chargeTurnNumbered = (move: number): ChargeTurn | undefined => BY_NUMBER.get(move)
