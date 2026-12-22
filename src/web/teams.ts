// The team list's words (#87): both teams of Team Preview under the game, each side under the
// panel's heading for it, the far side first as the game shows it at the top. A side that showed an
// open team sheet (#168) adds each Pokémon's set. The view writes them as text, never as markup:
// the names come from other people's replays.
import type { PreviewMember, SheetMember, Side } from '../script/types'
import type { ReplaySummary } from './replay-choice'
import { sideLine } from './status'

/** One Pokémon of a column: its line and, from an open team sheet, the lines of its set. */
export interface TeamMember {
  readonly text: string
  /** "Item · Ability · Tera Type" and the moves joined by commas; a line with nothing is left out. */
  readonly set?: readonly string[]
}

/** One side's column: its heading and one entry per Pokémon, in the log's order. */
export interface TeamList {
  readonly heading: string
  readonly members: readonly TeamMember[]
}

/** The columns' order: the far side first, as the game shows it at the top. */
export const TEAM_SIDES: readonly Side[] = ['far', 'near']
const SIGNS = { M: '♂', F: '♀' } as const
/** The level a battle shows no level for; Showdown's details leave it out too. */
const FULL_LEVEL = 100

/**
 * The space before the sign (#129), the level's number (#160) and a set line's separator (#168), a
 * no-break one: a narrow column keeps each on the line of the word before it.
 */
const KEPT_SPACE = '\u00a0'

/** "Zoroark ♀ Lv. 50": the species, its sign when the log gives one, its level below 100. */
function memberText({ species, gender, level }: PreviewMember): string {
  const sign = gender === undefined ? '' : `${KEPT_SPACE}${SIGNS[gender]}`
  const shownLevel = level < FULL_LEVEL ? ` Lv.${KEPT_SPACE}${String(level)}` : ''
  return `${species}${sign}${shownLevel}`
}

const said = (line: string): boolean => line !== ''

/** "Choice Scarf · Intimidate · Tera Flying" and "U-turn, Rock Slide": an empty part says nothing. */
function setLines({ item = '', ability = '', teraType, moves }: SheetMember): string[] {
  const tera = teraType === undefined ? '' : `Tera ${teraType}`
  return [[item, ability, tera].filter(said).join(`${KEPT_SPACE}· `), moves.join(', ')].filter(said)
}

/**
 * A side's sets in Team Preview's order, or none. Showdown writes the sheet in that order; a sheet
 * of another length cannot pair by order, so its side shows names alone.
 */
function sheetOf(
  { preview, sheets }: Pick<ReplaySummary, 'preview' | 'sheets'>,
  side: Side,
): readonly SheetMember[] | undefined {
  const sheet = sheets?.[side]
  return sheet?.length === preview?.[side].length ? sheet : undefined
}

/** Both columns, far side first; none for a replay without Team Preview. */
export function teamLists(
  summary: Pick<ReplaySummary, 'players' | 'ratings' | 'preview' | 'sheets'>,
): readonly TeamList[] | undefined {
  const { players, ratings, preview } = summary
  if (preview === undefined) return undefined
  return TEAM_SIDES.map((side) => {
    const sheet = sheetOf(summary, side)
    return {
      heading: sideLine(side, players[side], ratings?.[side]),
      members: preview[side].map((member, at) => {
        const set = sheet?.[at]
        return { text: memberText(member), ...(set === undefined ? {} : { set: setLines(set) }) }
      }),
    }
  })
}
