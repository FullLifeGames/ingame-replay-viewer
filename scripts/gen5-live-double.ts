// What the live runs' player presses in Black 2's menus for a double (#199): each Pokémon of the
// turn menu in turn, a move with the target screen after it, a switch through the party list, and
// the party lists after a faint or in the middle of a turn, which ask for a pair. The keys are the
// ones the menu probe saw (the lane's step 1): the cursor remembers the back button, so a screen's
// first button is reached by Up Up Left; the party list asks for the place of the first pick when
// both places are open, and takes the second pick with no place. The taps use the grids of
// gen5-live-keys.ts, whose move buttons the target screen's plates repeat. No number of pokebw2.
// Plain Node loads this module with the run scripts, so it imports no value from src/ (whose
// imports lack extensions); the request's rules are in gen5-live-double-game.ts, which Vite's
// runner loads.

import { gridKeys } from '../src/gen5/live-grid.ts'
import type { Button } from '../src/gen5/macro.ts'
import type { Menu } from '../src/gen5/menu.ts'
import type { PlacePick } from '../src/live/answer.ts'
import { gridTap, POKEMON, SHIFT, type Tap } from './gen5-live-keys.ts'

/** What the player presses for one Pokémon of a double. A move names its place in the Pokémon's
 * own list and the plate it aims at; a switch the party slot that comes in and the place it
 * fills, 0 the left one. */
export type PlaceGame =
  | {
      readonly kind: 'move'
      readonly place: number
      /** The plate that a tap presses, as Showdown's target says. */
      readonly plate: number
      /** The plates the target screen offers, as far as the request tells; empty where it does
       * not (a spread move). */
      readonly offered: readonly number[]
    }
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

/** One menu in this many goes by touch in the live run, counted from the first menu; the dry mode
 * counts the same. */
export const TOUCH_EVERY = 3

/** The keys back to the first Pokémon's first screen from the deepest page. */
export const DOUBLE_BACK: readonly Button[] = Array.from({ length: 8 }, () => 'B' as const)

/** The keys back from a party Pokémon's own page to its list: three B's, since one B from the
 * summary page led to the Pokémon's own page again (the run of 13 December 2026). */
export const LIST_BACK: readonly Button[] = ['B', 'B', 'B']

/** A screen's first button, as the cursor's memory leaves it: X wakes the cursor. */
const HOME: readonly Button[] = ['X', 'Up', 'Up', 'Left']

/** FIGHT in a double: the button is narrower than a single's and sits above the party's balls. */
const FIGHT: Tap = { name: 'FIGHT', x: 0.5, y: 0.34 }

/** The target screen's plate as a tap: its plates repeat the move buttons' grid. */
const plateTap = (plate: number): Tap => ({
  ...gridTap('move', plate),
  name: `plate${String(plate + 1)}`,
})

/** One screen's presses: its keys and its taps, and the name of the screen they open. */
export interface Screen {
  /** Set where the screen goes by taps even when the pick goes by keys: no key path is known. */
  readonly by?: 'taps'
  readonly opens: string
  readonly keys: readonly Button[]
  readonly taps: readonly Tap[]
}

/** The presses of one Pokémon of a turn's menu: FIGHT, the move, its target; or POKÉMON, the slot
 * and the switch. */
function turnScreens(game: PlaceGame): Screen[] {
  if (game.kind === 'switch') {
    return [
      { opens: 'list', keys: ['X', 'Up', 'Right', 'A'], taps: [POKEMON] },
      {
        opens: 'done',
        keys: [...gridKeys(game.slot), 'A', 'A'],
        taps: [gridTap('slot', game.slot), SHIFT],
      },
    ]
  }
  const press = (grid: number): Button[] => [...HOME, ...gridKeys(grid), 'A']
  const path = targetKeys(game.plate, game.offered)
  const target: Screen = {
    opens: 'done',
    keys: path ?? [],
    taps: [plateTap(game.plate)],
    ...(path === undefined && { by: 'taps' as const }),
  }
  return [
    { opens: 'moves', keys: ['X', 'Up', 'A'], taps: [FIGHT] },
    { opens: 'targets', keys: press(game.place), taps: [gridTap('move', game.place)] },
    target,
  ]
}

/** The keys to the target screen's `plate` from its first button, or undefined where they would
 * cross a plate that is not on offer, whose way the cursor takes is unknown. With one plate on
 * offer, HOME and A press it wherever it stands (seen: Protect's own plate, for the left and the
 * right Pokémon; an ally-only move's ally follows the same rule and is unseen). Otherwise the path
 * from the upper left plate crosses plates on offer alone. */
export function targetKeys(plate: number, offered: readonly number[]): Button[] | undefined {
  const on = (at: number) => offered.includes(at)
  if (offered.length <= 1 || plate === 0) return [...HOME, 'A']
  if (!on(0)) return undefined
  if (plate === 1) return [...HOME, 'Right', 'A']
  if (plate === 2) return [...HOME, 'Down', 'A']
  if (on(1)) return [...HOME, 'Right', 'Down', 'A']
  return on(2) ? [...HOME, 'Down', 'Right', 'A'] : undefined
}

/** The presses of a forced pair: each pick's slot and the switch, and after the first the place it
 * fills, when both places are open. All go by taps: a party list's cursor is hidden after a touch
 * input, and the first arrow is lost (the run of 13 December 2026: X did not wake it either). */
function forcedScreens({ places, asks }: DoubleGame): Screen[] {
  return places.flatMap((pick, i): Screen[] => {
    if (pick.kind !== 'switch') return []
    const tap = (opens: string, taps: Tap[]): Screen => ({ opens, keys: [], taps, by: 'taps' })
    const page = tap('page', [gridTap('slot', pick.slot)])
    const last = asks && i === 0 ? 'place' : 'done'
    const shift = tap(last, [SHIFT])
    if (!asks || i > 0) return [page, shift]
    return [page, shift, tap('done', [gridTap('slot', pick.at)])]
  })
}

/** The screens that lead to `game` in `menu`, one after the other. */
export function doubleScreens(menu: Menu, game: DoubleGame): Screen[] {
  return menu === 'turn' ? game.places.flatMap(turnScreens) : forcedScreens(game)
}

/** The words that tell a log line which screens of a key pick go by taps: a target whose key path
 * would cross a plate not on offer, and every screen of a forced list. */
export const tapNote = (screens: readonly Screen[]): string => {
  const names = screens.filter(({ by }) => by === 'taps').map(({ opens }) => opens)
  return names.length > 0 ? ` (by taps: ${names.join(', ')})` : ''
}

/** The keys that lead to `game` in `menu`, one at a time. */
export const doubleKeys = (menu: Menu, game: DoubleGame): Button[] =>
  doubleScreens(menu, game).flatMap(({ keys }) => keys)

/** The log's words for a pick pressed as keys: its keys and the screens that go by taps. */
export function keysLine(menu: Menu, game: DoubleGame): string {
  const screens = doubleScreens(menu, game)
  const keys = screens.flatMap((screen) => screen.keys)
  if (keys.length > 0) return `keys ${keys.join(' ')}${tapNote(screens)}`
  return `taps only (${screens.map(({ opens }) => opens).join(', ')})`
}

/** The taps that lead to `game` in `menu`. */
export const doubleTaps = (menu: Menu, game: DoubleGame): Tap[] =>
  doubleScreens(menu, game).flatMap(({ taps }) => taps)

/** Presses each screen with `press`, which gives false when the pick cannot go on (a tap
 * another element covers): no later screen is pressed then. `opened` runs after each but the
 * last, once the screen it opened stands (the run's frame of it). */
export async function eachScreen(
  screens: readonly Screen[],
  press: (screen: Screen) => Promise<boolean>,
  opened: (screen: Screen, at: number) => Promise<void>,
): Promise<void> {
  for (const [at, screen] of screens.entries()) {
    if (!(await press(screen))) return
    if (at < screens.length - 1) await opened(screen, at)
  }
}
