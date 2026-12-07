// The place of a Pokémon among its side's active Pokémon: one in a single, left and right in a
// double (#157). Its imports carry their extensions and name types alone, so plain Node loads it
// where Black 2's run scripts load the Gen 5 backend (#167).
import type { PlacedRef, Position } from './types.ts'

/** A double's positions by their place among the client's active Pokémon of a side. */
export const POSITIONS: readonly Position[] = ['left', 'right']

/** The place of `ref` among the client's active Pokémon of its side; a single has one place. */
export function placeOf({ position }: PlacedRef): number {
  return position === undefined ? 0 : POSITIONS.indexOf(position)
}
