// Open team sheets (#168): once both players agree, Showdown writes each team as a packed team
// after Team Preview (`|showteam|p1|<packed team>`). @pkmn/protocol does not know the line, so
// the build hands it here; @pkmn/sets unpacks the team with the dex's names.

import type { Battle } from '@pkmn/client'
import { Dex } from '@pkmn/dex'
import { Team } from '@pkmn/sets'
import type { PokemonSet } from '@pkmn/sets'

import type { LogLine } from './lines'
import { sideOf } from './refs'
import type { SheetMember, Side } from './types'

const SHEET = '|showteam|'

/** Whether `line` is an open team sheet. */
export const isSheetLine = ({ text }: LogLine): boolean => text.startsWith(SHEET)

/** A set as the script keeps it: the species, never a nickname, and the parts the sheet gives. */
const memberOf = ({
  species,
  item,
  ability,
  moves,
  nature,
  teraType,
}: PokemonSet): SheetMember => ({
  species,
  ...(item ? { item } : {}),
  ...(ability ? { ability } : {}),
  moves,
  ...(nature ? { nature } : {}),
  ...(teraType ? { teraType } : {}),
})

/** The side and sets of an open team sheet, or undefined when @pkmn/sets cannot unpack it. */
export function sheetOf(
  battle: Battle,
  line: LogLine,
): { readonly side: Side; readonly members: readonly SheetMember[] } | undefined {
  const [player = '', ...packed] = line.text.slice(SHEET.length).split('|')
  const team = Team.unpack(packed.join('|'), Dex)?.team
  if (team === undefined || team.length === 0) return undefined
  return { side: sideOf(battle, player, line.index), members: team.map(memberOf) }
}
