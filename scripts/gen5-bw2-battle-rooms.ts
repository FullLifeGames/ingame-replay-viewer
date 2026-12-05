// The battle backgrounds that the game's own setups of special battles pick (#161), from pokebw2 at
// its pin: the tournament, its final and the competition's stage (wbt_battle.c), Ghetsis' battle
// (tr_tool.c), the colours of Black Tower and White Treehollow (fld_btl_inst_tool.c), and a
// terrain with a backdrop that no battle of the game uses. Each reader takes what the function or
// the table gives and leaves the rest to the background's zone (gen5-bw2-backgrounds.ts); it stops
// by the function's or the table's name when the code it takes is gone, and shows no number.
import type { BackgroundName } from '../src/gen5/background.ts'
import { bodyOf, closingBrace, literal, rowsOf, stripComments } from './gen5-bw2-c.ts'
import { bw2Error } from './gen5-bw2-error.ts'

/** The files the readers take, by role. */
export const ROOM_SOURCES = {
  tournament: 'src/tournament/wbt_battle.c',
  dungeon: 'src/battle/fld_btl_inst_tool.c',
  classBackgrounds: 'src/system/tr_tool.c',
}

/** A row of the background table: the backdrop (`fields`) and the ground (`stages`) by terrain,
 * whether the season picks their variant, and whether the zone lights them. */
export interface BackgroundRow {
  light: unknown
  seasonal: unknown
  fields: unknown[]
  stages: unknown[]
}

/** The tables the readers look into: the background table, the number of backdrops, and the terrain
 * of each tile class. */
export interface RoomTables {
  rows: readonly BackgroundRow[]
  backdrops: number
  tileTerrains: Readonly<Record<string, number>>
}

/** What a setup of the game gives for a background, or a film set's place, which holds what it shows
 * as one text; the background's zone gives the rest. */
export interface Room {
  bgType?: number
  terrain?: number
  season?: number
  shown?: string
  alternateFieldVariant?: boolean
}

type Colour = 1 | 2 | 3 | 4
/** The backgrounds of the set that the game's own setups pick. */
export type RoomName = Extract<
  BackgroundName,
  | 'tournament'
  | 'tournament_final'
  | 'competition'
  | 'ghetsis'
  | `${'black_tower' | 'white_treehollow'}_${Colour}`
  | 'brush'
>

const TOURNAMENT = 'WbtBattle_SetupBattle'
const DUNGEON = 'SetupInfinityDungeonBattle'
const CLASS_BACKGROUNDS = 'TR_CLASS_BATTLE_BG_OVERRIDES'
const GHETSIS = 'TRAINER_CLASS_TEAM_PLASMA_GHETSIS'

/** True when `value` indexes a list of `length`. */
export const inside = (value: unknown, length: number) =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < length

/** What `name`'s body runs when its condition on `given` (`given == value`) holds, and its else. */
function branches(source: string, name: string, given: string, value: string) {
  const body = bodyOf(stripComments(source), `${name}(`)
  const at = body.search(new RegExp(`\\b${given}\\s*==\\s*${value}\\b`))
  const open = at < 0 ? -1 : body.indexOf('{', at)
  if (open < 0) throw bw2Error(`${name} has no branch on ${given}`)
  const end = closingBrace(body, open)
  const other = /^\s*else\s*\{/.exec(body.slice(end))
  if (other === null) throw bw2Error(`${name} has no else of ${given}`)
  const from = end + other[0].length
  return {
    holds: body.slice(open + 1, end - 1),
    fails: body.slice(from, closingBrace(body, from - 1) - 1),
  }
}

/** The text that `branch` of `name` assigns to the environment's `member`. */
const assignedText = (branch: string, member: string) =>
  new RegExp(`\\benv\\.${member}\\s*=\\s*(\\w+)\\s*;`).exec(branch)?.[1] ?? ''

/** The number that `branch` of `name` assigns to the environment's `member`. */
function assigned(branch: string, name: string, member: string): number {
  const value = literal(assignedText(branch, member))
  if (value === undefined) throw bw2Error(`${name} gives env.${member} no plain number`)
  return value
}

/** The row and the terrain that `branch` of the tournament's setup assigns. */
const stage = (branch: string): Room => ({
  bgType: assigned(branch, TOURNAMENT, 'bgType'),
  terrain: assigned(branch, TOURNAMENT, 'terrain'),
})

/** The tournament's battles: its rounds, its final, and the competition's stage. */
function tournamentRooms(source: string) {
  const { holds, fails } = branches(source, TOURNAMENT, 'isWcs', 'TRUE')
  const final = /==\s*WBT_ROUND_FINAL\s*\)\s*\{[^{}]*\balternateFieldVariant\s*=\s*TRUE\s*;/
  if (!final.test(fails)) throw bw2Error(`${TOURNAMENT} gives the final no alternateFieldVariant`)
  const tournament = stage(fails)
  return {
    tournament,
    tournament_final: { ...tournament, alternateFieldVariant: true },
    competition: stage(holds),
  }
}

/** The row that Ghetsis' class puts in place of his zone's. */
function ghetsisRoom(source: string): Room {
  const row = rowsOf(stripComments(source), CLASS_BACKGROUNDS).find(([cls]) => cls === GHETSIS)
  const bgType = literal(row?.[1] ?? '')
  if (bgType === undefined) throw bw2Error(`${CLASS_BACKGROUNDS} gives ${GHETSIS} no row`)
  return { bgType }
}

/** Both towers' terrains: the setup's branch on Black 2, and its else for White 2. The row is the
 * tower's area, which the setup takes from its caller. */
function towerTerrains(source: string): { black: number; white: number } {
  const { holds, fails } = branches(source, DUNGEON, 'version', 'VERSION_BLACK2')
  if ([holds, fails].some((branch) => assignedText(branch, 'bgType') !== 'bgType')) {
    throw bw2Error(`${DUNGEON} takes env.bgType from elsewhere`)
  }
  return {
    black: assigned(holds, DUNGEON, 'terrain'),
    white: assigned(fails, DUNGEON, 'terrain'),
  }
}

/** A tower's four colours at its terrain: the first row of each backdrop the rows show there. */
function colours({ rows, backdrops }: RoomTables, terrain: number): Record<Colour, Room> {
  const shown = rows.map((row) => row.fields[terrain])
  const firsts = shown.flatMap((backdrop, bgType) =>
    inside(backdrop, backdrops) && shown.indexOf(backdrop) === bgType ? [{ bgType, terrain }] : [],
  )
  const [first, second, third, fourth, ...more] = firsts
  if (!first || !second || !third || !fourth || more.length > 0) {
    throw bw2Error(`a terrain of ${DUNGEON} shows another number of colours than the set`)
  }
  return { 1: first, 2: second, 3: third, 4: fourth }
}

/** The first of the two terrains that the rows list and that neither a tile class nor a tower gives
 * a battle. The second one's floor shows a black hole on screen, so the set leaves it out (#161). */
function unusedTerrain({ rows, tileTerrains }: RoomTables, towers: number[]): Room {
  const used = new Set([...Object.values(tileTerrains), ...towers])
  const [first, second, ...more] = [...(rows[0]?.fields ?? []).keys()].filter((t) => !used.has(t))
  if (first === undefined || second === undefined || more.length > 0) {
    throw bw2Error('the terrains that no tile class and no tower names are not two')
  }
  return { terrain: first }
}

/** Each background that the game's own setups pick, with what they give for it. */
export function battleRooms(
  input: Record<keyof typeof ROOM_SOURCES, string>,
  tables: RoomTables,
): Record<RoomName, Room> {
  const towers = towerTerrains(input.dungeon)
  const black = colours(tables, towers.black)
  const white = colours(tables, towers.white)
  return {
    ...tournamentRooms(input.tournament),
    ghetsis: ghetsisRoom(input.classBackgrounds),
    black_tower_1: black[1],
    black_tower_2: black[2],
    black_tower_3: black[3],
    black_tower_4: black[4],
    white_treehollow_1: white[1],
    white_treehollow_2: white[2],
    white_treehollow_3: white[3],
    white_treehollow_4: white[4],
    brush: unusedTerrain(tables, Object.values(towers)),
  }
}
