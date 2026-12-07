// The film sets of Pokéstar Studios as battle backgrounds (#161), from pokebw2's tables at its
// pin. The game shows them in a film alone: no row of the background table names one. But the
// battle's view (BtlvEffect_Init) takes the row and the terrain with no bound, and
// BtlvField_Create and BtlvStage_Create take the season so. So a terrain past the end of a row's
// lists reads a later byte of the same table as the backdrop, and the byte one list further as the
// ground. This module looks for the place whose two bytes show a given set on a given ground; its
// readers of a backdrop and a ground also give the models by which gen5-bw2-backgrounds.ts
// compares the set's looks. Every width comes from the lists' lengths in the JSON, whose order is
// the one that pokebw2's tools/data/battle_bg_data.py packs. A place past the end of a table
// counts as none, and the errors show no number.
import type { BackgroundName } from '../src/gen5/background.ts'
import { bw2Error } from './gen5-bw2-error.ts'

/** The film sets of the set. */
export type StudioName = Extract<BackgroundName, `studio_${string}`>

/** A row of the background table, as far as the view reads it. */
interface Row {
  light: unknown
  seasonal: unknown
  fields: unknown[]
  stages: unknown[]
}

/** A backdrop's or a ground's resources by variant: the models, and lists of animations. */
export interface Resources {
  models: unknown[]
  animations: unknown[]
}

export interface StudioTables {
  rows: readonly Row[]
  fields: readonly Resources[]
  stages: readonly Resources[]
}

/** Where the view finds a background, and what it shows there, as one text. */
export interface StudioPlace {
  bgType: number
  terrain: number
  /** The season, where the row has seasons. */
  season?: number
  shown: string
}

/** The game's sums and products of words wrap here, and a season is a byte. */
const WORD = 2 ** 32
const SEASONS = 2 ** 8

const cells = (value: unknown): unknown[] => (Array.isArray(value) ? value.flatMap(cells) : [value])

/** How many cells stand before `key` in a packed entry. */
const before = (entry: object, key: string) =>
  Object.values(entry).slice(0, Object.keys(entry).indexOf(key)).flatMap(cells).length

/** A table as the game holds it, entry behind entry, with no bound between them. */
function packed(entries: readonly object[]) {
  const all = entries.flatMap((entry) => Object.values(entry).flatMap(cells))
  return { all, width: all.length / entries.length }
}

/** Reads a resource: `list` counts the models as the first list. undefined is past the table. */
function reader(entries: readonly Resources[]) {
  const { all, width } = packed(entries)
  const [first] = entries
  const start = first === undefined ? 0 : before(first, 'models')
  const variants = first?.models.length ?? 0
  const lists = (width - start) / variants
  const read = (id: number, list: number, at: number) =>
    all[id * width + start + list * variants + at]
  return { read, animations: Array.from({ length: lists - 1 }, (_, at) => at + 1) }
}

/** What BtlvField_Create shows of a backdrop in a variant: the model, or the first variant's for
 * none, and the variant's animations. */
export function backdropReader(fields: readonly Resources[]) {
  const { read, animations } = reader(fields)
  const model = (id: number, variant: number) => {
    const own = read(id, 0, variant)
    return own === null ? read(id, 0, 0) : own
  }
  const shown = (id: number, variant: number) =>
    [model(id, variant), ...animations.map((list) => read(id, list, variant))].map(String).join(' ')
  return { model, shown }
}

/** What BtlvStage_Create shows of a ground in a variant, or in the first one for none: a model and
 * its animations for each side, or with `still` the models alone. */
export function groundReader(stages: readonly Resources[], still = false) {
  const { read, animations } = reader(stages)
  const lists = still ? [0] : [0, ...animations]
  return (id: number, variant: number) => {
    const at = read(id, 0, 2 * variant) === null ? 0 : 2 * variant
    return lists
      .flatMap((list) => [read(id, list, at), read(id, list, at + 1)])
      .map(String)
      .join(' ')
  }
}

/** The row number whose entry starts at `start`, once the product with the row's width wraps. */
function rowAt(start: number, width: number): number | undefined {
  const turns = Array.from({ length: width }, (_, turn) => (start + turn * WORD) / width)
  return turns.find((row) => Number.isInteger(row))
}

/** The background table's bytes, and two starts of a row without a light: a row of the table without
 * seasons, and the first place that reads as a row with seasons. */
function tableOf(rows: readonly Row[]) {
  const [first] = rows
  if (first === undefined) throw bw2Error('the background table has no row')
  const { all, width } = packed(rows)
  const bytes = all.map(Number)
  const [light, seasonal] = [before(first, 'light'), before(first, 'seasonal')]
  const dark = [...bytes.keys()].flatMap((start) => {
    const row = bytes[start + light] === 0 ? rowAt(start, width) : undefined
    return row === undefined ? [] : [{ row, start, seasons: (bytes[start + seasonal] ?? 0) !== 0 }]
  })
  const still = dark.find(({ row, seasons }) => !seasons && row < rows.length)
  const turning = dark.find(({ seasons }) => seasons)
  if (still === undefined || turning === undefined) {
    throw bw2Error('the background table has no row without a light')
  }
  return {
    bytes,
    still,
    turning,
    backdrops: before(first, 'fields'),
    grounds: before(first, 'stages'),
  }
}

/** The film sets in the file's order, each with the variants that are its looks: the backdrops that
 * no row names and that have more than one. The studio's green screen and its unfinished picture
 * have one each. */
export function studioSets({ rows, fields }: StudioTables) {
  const named = new Set(rows.flatMap((row) => row.fields))
  return fields.flatMap(({ models }, backdrop) => {
    const looks = [...models.keys()].filter((variant) => models[variant] !== null)
    return named.has(backdrop) || looks.length < 2 ? [] : [{ backdrop, looks }]
  })
}

/** Finds the place in the background table of a set's look on the ground `floor`: the first season
 * that shows it, and the first place in that season. */
function finder({ rows, fields, stages }: StudioTables, floor: number) {
  const { bytes, still, turning, backdrops, grounds } = tableOf(rows)
  const places = [...bytes.keys()].slice(backdrops, backdrops - grounds)
  const seasons = Array.from({ length: SEASONS }, (_, season) => season)
  const backdrop = backdropReader(fields)
  const ground = groundReader(stages)
  const byte = (at: number) => bytes[at] ?? -1
  const floorShown = ground(floor, 0)
  return (set: number, look: number): StudioPlace | undefined => {
    const [model, shown] = [backdrop.model(set, look), backdrop.shown(set, look)]
    const shows = (at: number, season: number) =>
      backdrop.model(byte(at), season) === model &&
      backdrop.shown(byte(at), season) === shown &&
      ground(byte(at + grounds - backdrops), season) === floorShown
    for (const season of seasons) {
      const at = places.find((place) => shows(place, season))
      if (at === undefined) continue
      const { row: bgType, start } = season === 0 ? still : turning
      const terrain = (at - start - backdrops + WORD) % WORD
      const place = { bgType, terrain, shown: `${shown} on ${floorShown}` }
      return season === 0 ? place : { ...place, season }
    }
    return undefined
  }
}

/** The place of each film set in `names`, on the ground `floor`. Throws by name on a look the file
 * lacks and on one that no place shows. */
export function studioPlaces(
  names: readonly StudioName[],
  tables: StudioTables,
  floor: number,
): Record<string, StudioPlace> {
  const sets = studioSets(tables)
  const find = finder(tables, floor)
  return Object.fromEntries(
    names.map((name) => {
      const [set = 0, look = 0] = name.split('_').slice(1).map(Number)
      const film = sets[set - 1]
      const variant = film?.looks[look - 1]
      if (film === undefined || variant === undefined) {
        throw bw2Error(`the backdrops hold no ${name}`)
      }
      const place = find(film.backdrop, variant)
      if (place === undefined) throw bw2Error(`no place of the background table shows ${name}`)
      return [name, place]
    }),
  )
}
