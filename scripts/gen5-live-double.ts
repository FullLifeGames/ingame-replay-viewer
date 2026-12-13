// What the live runs' player presses in Black 2's menus for a double (#199): each Pokémon of the
// turn menu in turn, a move with the target screen after it, a switch through the party list, and
// the party lists after a faint or in the middle of a turn, which ask for a pair. The keys are the
// ones the menu probe saw (the lane's step 1): the cursor remembers the back button, so a screen's
// first button is reached by Up Up Left; the party list asks for the place of the first pick when
// both places are open, and takes the second pick with no place. The taps use the grids of
// gen5-live-keys.ts, whose move buttons the target screen's plates repeat. No number of pokebw2.
import type { Protocol } from '@pkmn/protocol'

import { forcedPlaces } from '../src/gen5/live-round.ts'
import type { Button } from '../src/gen5/macro.ts'
import type { Menu } from '../src/gen5/menu.ts'
import type { PlacePick } from '../src/live/answer.ts'
import { allPicks } from '../src/live/draw.ts'
import { gameOf } from './gen5-live-acts.ts'
import { gridKeys, gridTap, POKEMON, SHIFT, type Tap } from './gen5-live-keys.ts'

/** What the player presses for one Pokémon of a double. A move names its place in the Pokémon's
 * own list and the plate it aims at; a switch the party slot that comes in and the place it
 * fills, 0 the left one. */
export type PlaceGame =
  | { readonly kind: 'move'; readonly place: number; readonly plate: number }
  | { readonly kind: 'switch'; readonly slot: number; readonly at: number }

/** The picks of a double's request: the Pokémon that act, left first, and whether a party list
 * asks for the place of its first pick (both places open). */
export interface DoubleGame {
  readonly places: readonly PlaceGame[]
  readonly asks: boolean
}

/** One answer a double's request takes: the choice without its request ID, the picks behind it and
 * the game's presses. */
export interface DoubleOption {
  readonly choice: string
  readonly picks: readonly PlacePick[]
  readonly game: DoubleGame
}

/** The target screen's plate for Showdown's `target`: above are the foe's places as the screen
 * shows them, its second one on the left, below the player's own places. A move that takes no
 * target confirms on the first plate. */
export function plateOf(target: number | undefined): number {
  if (target === undefined) return 0
  if (target > 0) return target === 1 ? 1 : 0
  return target === -1 ? 2 : 3
}

/** The game's presses for `picks` of the Pokémon at each place of `request`. */
export function gameOfDouble(request: Protocol.Request, picks: readonly PlacePick[]): DoubleGame {
  const places = picks.flatMap((pick, at): PlaceGame[] => {
    if (pick.kind === 'switch') return [{ kind: 'switch', slot: pick.slot, at }]
    if (pick.kind !== 'move') return []
    return [{ kind: 'move', place: gameOf(request, pick, at).place, plate: plateOf(pick.target) }]
  })
  return { places, asks: forcedPlaces(request).length === 2 }
}

/** Every answer `request` takes, each with the game's presses. */
export const doubleOptions = (request: Protocol.Request): DoubleOption[] =>
  allPicks(request).map(({ picks, choice }) => ({
    choice,
    picks,
    game: gameOfDouble(request, picks),
  }))

/** The keys back to the first Pokémon's first screen from the deepest page. */
export const DOUBLE_BACK: readonly Button[] = Array.from({ length: 8 }, () => 'B' as const)

/** A screen's first button, as the cursor's memory leaves it: X wakes the cursor. */
const HOME: readonly Button[] = ['X', 'Up', 'Up', 'Left']

/** The keys from slot `from` to slot `to` of a list of two columns: rows first, then the column. */
function walk(from: number, to: number): Button[] {
  const rows = Math.floor(to / 2) - Math.floor(from / 2)
  const down = Array.from({ length: Math.abs(rows) }, () => (rows > 0 ? 'Down' : 'Up') as Button)
  if (from % 2 === to % 2) return down
  return [...down, to % 2 === 1 ? 'Right' : 'Left']
}

/** The keys of one Pokémon of a turn's menu: FIGHT, the move, its target; or POKÉMON, the slot and
 * the switch. */
function turnKeys(game: PlaceGame): Button[] {
  if (game.kind === 'switch') return ['X', 'Up', 'Right', 'A', ...gridKeys(game.slot), 'A', 'A']
  const press = (grid: number): Button[] => [...HOME, ...gridKeys(grid), 'A']
  return ['X', 'Up', 'A', ...press(game.place), ...press(game.plate)]
}

/** The keys of a forced pair: each pick's slot and the switch, and after the first the place it
 * fills, when both places are open; the cursor stands on the slot picked, then on the place. */
function forcedKeys({ places, asks }: DoubleGame): Button[] {
  let cursor = 0
  return places.flatMap((pick, i): Button[] => {
    if (pick.kind !== 'switch') return []
    const keys: Button[] = [...walk(cursor, pick.slot), 'A', 'A']
    cursor = pick.slot
    if (!asks) return keys
    if (i > 0) return keys
    const place = [...walk(cursor, pick.at), 'A' as const]
    cursor = pick.at
    return [...keys, ...place]
  })
}

/** The keys that lead to `game` in `menu`, one at a time. */
export function doubleKeys(menu: Menu, game: DoubleGame): Button[] {
  if (menu === 'turn') return game.places.flatMap(turnKeys)
  return forcedKeys(game)
}

/** FIGHT in a double: the button is narrower than a single's and sits above the party's balls. */
const FIGHT: Tap = { name: 'FIGHT', x: 0.5, y: 0.34 }

/** The target screen's plate as a tap: its plates repeat the move buttons' grid. */
const plateTap = (plate: number): Tap => ({
  ...gridTap('move', plate),
  name: `plate${String(plate + 1)}`,
})

/** The taps of one Pokémon of a turn's menu. */
function turnTaps(game: PlaceGame): Tap[] {
  if (game.kind === 'switch') return [POKEMON, gridTap('slot', game.slot), SHIFT]
  return [FIGHT, gridTap('move', game.place), plateTap(game.plate)]
}

/** The taps of a forced pair: each pick's slot and SHIFT, and the place after the first. */
function forcedTaps({ places, asks }: DoubleGame): Tap[] {
  return places.flatMap((pick, i): Tap[] => {
    if (pick.kind !== 'switch') return []
    const taps = [gridTap('slot', pick.slot), SHIFT]
    return asks && i === 0 ? [...taps, gridTap('slot', pick.at)] : taps
  })
}

/** The taps that lead to `game` in `menu`. */
export function doubleTaps(menu: Menu, game: DoubleGame): Tap[] {
  if (menu === 'turn') return game.places.flatMap(turnTaps)
  return forcedTaps(game)
}
