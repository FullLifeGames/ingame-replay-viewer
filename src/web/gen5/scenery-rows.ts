// What the panel of the sceneries says and offers at one moment (#273): the line and the button of
// the picture walk at its top, the list of places with their pictures, and the looks of the chosen
// place with the word on when a choice counts. The panel draws these rows and decides nothing of
// its own.
import { type BackgroundName, type PlaceName, PLACES } from '../../gen5/background.ts'
import type { SceneryTime, SceneryWalk } from './live-scenery.ts'
import { AS_GIVEN, lookWord, PLACE_WORDS, placesIn, SCENERY_GROUPS } from './scenery-words.ts'

/** What the rows are made from. */
export interface SceneryRowsState {
  /** The player's choice, or undefined for "As the battle gives it". */
  readonly choice: BackgroundName | undefined
  /** When a choice made now counts, which also tells whether a battle runs. */
  readonly takes: SceneryTime
  readonly walk: SceneryWalk
  /** The places without a picture, each by its first look. */
  readonly missing: readonly BackgroundName[]
}

interface SceneryTop {
  readonly line: string
  readonly button: { readonly word: 'Take the pictures' | 'Stop'; readonly off: boolean }
}

interface SceneryTile {
  /** The place's first look, which the tile chooses and whose picture it shows. */
  readonly place: PlaceName
  readonly word: string
  readonly picture: boolean
  readonly chosen: boolean
}

interface SceneryLook {
  readonly name: BackgroundName
  readonly word: string
  readonly chosen: boolean
}

export interface SceneryRows {
  /** Undefined once every place has its picture. */
  readonly top: SceneryTop | undefined
  readonly asGiven: { readonly word: string; readonly chosen: boolean }
  readonly groups: readonly { readonly word: string; readonly tiles: readonly SceneryTile[] }[]
  /** The looks of the chosen place, where it has more than one. */
  readonly looks: readonly SceneryLook[] | undefined
  /** When a choice counts, where it doesn't count at once. */
  readonly note: string | undefined
}

/** What the panel says of when a choice counts. The run in the battle room reads it here too. */
export const SCENERY_NOTES: Readonly<Record<SceneryTime, string | undefined>> = {
  now: undefined,
  'after-turn': 'Changes after this turn.',
  'after-pick': 'Changes after your pick.',
  'at-start': 'The battle starts with it.',
  'once-started': 'Changes once the battle has started.',
  'next-battle': 'The next battle starts with it.',
}

const take = (line: string, off = false): SceneryTop => ({
  line,
  button: { word: 'Take the pictures', off },
})

const stop = (line: string, off = false): SceneryTop => ({
  line,
  button: { word: 'Stop', off },
})

/** The times at which no battle stands in the game, so that no walk can start. */
const NO_BATTLE: readonly SceneryTime[] = ['at-start', 'once-started', 'next-battle']

/** The line and the button while no walk runs. */
function offer({ takes, missing }: SceneryRowsState): SceneryTop {
  if (NO_BATTLE.includes(takes)) return take('Your game takes the pictures during a battle.', true)
  if (missing.length === PLACES.length)
    return take(
      'Your game can take small pictures of the places. It stands still for 10 to 20 seconds.',
    )
  return take(
    missing.length === 1
      ? '1 place has no picture yet.'
      : `${String(missing.length)} places have no picture yet.`,
  )
}

/** The count of the walk with `taken` places done. */
export const countLine = (taken: number): string =>
  `Taking pictures: ${String(taken)} of ${String(PLACES.length)}`

function topOf(state: SceneryRowsState): SceneryTop | undefined {
  const { walk, missing } = state
  if (missing.length === 0) return undefined
  if (walk === 'off') return offer(state)
  if (walk === 'asked') return stop('The pictures start after this turn.')
  return stop(countLine(PLACES.length - missing.length), walk === 'returning')
}

const looksOf = (choice: BackgroundName | undefined): readonly BackgroundName[] =>
  PLACES.find((looks) => (looks as readonly BackgroundName[]).includes(choice as BackgroundName)) ??
  []

function tile([first]: (typeof PLACES)[number], state: SceneryRowsState): SceneryTile {
  return {
    place: first,
    word: PLACE_WORDS[first].word,
    picture: !state.missing.includes(first),
    chosen: looksOf(state.choice)[0] === first,
  }
}

export function sceneryRows(state: SceneryRowsState): SceneryRows {
  const { choice, takes } = state
  const looks = looksOf(choice)
  return {
    top: topOf(state),
    asGiven: { word: AS_GIVEN, chosen: choice === undefined },
    groups: SCENERY_GROUPS.map((group) => ({
      word: group,
      tiles: placesIn(group).map((place) => tile(place, state)),
    })),
    looks:
      looks.length > 1
        ? looks.map((name) => ({ name, word: lookWord(name), chosen: name === choice }))
        : undefined,
    note: SCENERY_NOTES[takes],
  }
}
