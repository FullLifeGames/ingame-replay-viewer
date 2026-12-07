// The census of one replay against the Gen 3 battle script and stream (#171), with no emulator:
// each line that is not shown, as an unsupported line by its kind and the effect @pkmn names, or a
// phrase or mechanic fallback by its detail, or the class of its refusal. Pure: the replay JSON
// comes in, and only counts' keys go out. A key holds no player, nickname or replay id: an
// unsupported line keeps its kind, its keyword names and the effects @pkmn's dex knows, and a
// detail masks the players' names and the nicknames.
import { Dex } from '@pkmn/dex'
import { Protocol } from '@pkmn/protocol'

import { buildGen3Stream } from '../src/gen3/backend.ts'
import { buildBattleScript } from '../src/script/build.ts'
import type { BattleScript } from '../src/script/events.ts'
import { readReplay } from '../src/script/replay.ts'

/** What a census line counts: a dropped line no rule shows, or a fallback of the stream. */
export type CensusGroup = 'unsupported' | 'phrase' | 'mechanic'

/** One line that is not shown, by its group and its key. */
export interface CensusLine {
  readonly group: CensusGroup
  readonly key: string
}

interface CensusEntry {
  /** The log's `|gen|`, or 0 when it names none. */
  readonly gen: number
  /** The format as the replay JSON names it, or `unknown`. */
  readonly format: string
  /** The upload day, `YYYY-MM-DD` in UTC, or `unknown`. */
  readonly date: string
}

/** The census of one replay: its lines that are not shown, or the class of its refusal. */
export type CensusReplay =
  | (CensusEntry & { readonly lines: readonly CensusLine[] })
  | (CensusEntry & { readonly refused: string; readonly byDesign: boolean })

/** The prefixes of an effect in a log line's field. */
const EFFECT_PREFIX = /^(move|ability|item): /

/** A Pokémon's or a side's ident (`p1a: Nickname`, `p2: Player`), which names no effect. */
const IDENT = /^p\d[a-d]?(: |$)/

/** The keyword that names a Pokémon, never an effect. */
const OF = 'of'

/** @pkmn's name of `field` when its dex knows it as an effect or a species, else undefined. */
function dexName(field: string | undefined): string | undefined {
  if (field === undefined || IDENT.test(field)) return undefined
  const name = field.replace(EFFECT_PREFIX, '').split(', ')[0] ?? ''
  const tables = [Dex.species, Dex.moves, Dex.abilities, Dex.items, Dex.conditions, Dex.types]
  return tables.map((table) => table.get(name)).find((found) => found.exists)?.name
}

/**
 * The key of an unsupported line: its kind, the first effect @pkmn names in its fields, and its
 * keywords but `[of]`, `[from]` with the effect it names.
 */
export function lineKey(text: string): string {
  const { args, kwArgs } = Protocol.parseBattleLine(text)
  const [kind, ...fields] = args as readonly string[]
  const effect = fields.map(dexName).find((name) => name !== undefined)
  const keywords = Object.entries(kwArgs as Record<string, unknown>)
    .filter(([name]) => name !== OF)
    .map(([name, value]) => {
      const named = name === 'from' && typeof value === 'string' ? dexName(value) : undefined
      return named === undefined ? `[${name}]` : `[${name}] ${named}`
    })
  return [`|${String(kind)}|`, ...(effect === undefined ? [] : [effect]), ...keywords].join(' ')
}

/** `name` with each character a regular expression reads as syntax escaped. */
const escapeName = (name: string) => name.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')

/**
 * `text` with each of `names` masked as `<name>` where it stands as a whole word, the longest
 * first. A name of one character stays: it would mask the words of the detail.
 */
export function maskNames(text: string, names: readonly string[]): string {
  const escaped = names
    .filter((name) => name.length > 1)
    .sort((a, b) => b.length - a.length)
    .map(escapeName)
  if (escaped.length === 0) return text
  return text.replace(
    new RegExp(`(?<![\\p{L}\\p{N}])(${escaped.join('|')})(?![\\p{L}\\p{N}])`, 'gu'),
    '<name>',
  )
}

/** The entry's fields of a replay JSON as far as it holds them. */
function entryOf(json: unknown): CensusEntry {
  const fields = (typeof json === 'object' && json !== null ? json : {}) as Record<string, unknown>
  const log = typeof fields.log === 'string' ? fields.log : ''
  const gen = Number(/^\|gen\|(\d+)$/m.exec(log)?.[1] ?? 0)
  const format = typeof fields.format === 'string' ? fields.format : 'unknown'
  const time = fields.uploadtime
  const date =
    typeof time === 'number' ? new Date(time * 1000).toISOString().slice(0, 10) : 'unknown'
  return { gen, format, date }
}

/** The names a detail can hold: the players' and every nickname other than its species. */
const namesOf = (script: BattleScript, players: readonly string[]): string[] => [
  ...players,
  ...[...script.teams.near, ...script.teams.far].flatMap(({ name, species }) =>
    name === species ? [] : [name],
  ),
]

/** The lines of `json` that are not shown. */
function linesOf(json: unknown): CensusLine[] {
  const replay = readReplay(json)
  const script = buildBattleScript(replay.log)
  const { dropped, fallbacks } = buildGen3Stream(script)
  const names = namesOf(script, replay.players)
  const unsupported = dropped.flatMap(({ reason, text }) =>
    reason === 'unsupported' ? [{ group: 'unsupported' as const, key: lineKey(text) }] : [],
  )
  const noted = fallbacks.flatMap(({ kind, detail }) =>
    kind === 'phrase' || kind === 'mechanic'
      ? [{ group: kind, key: maskNames(detail, names) }]
      : [],
  )
  return [...unsupported, ...noted]
}

/** The census of one replay JSON; a replay that does not build names its error's class alone. A
 * refusal by design is a class whose name says so (`GameTypeRefusal`, `AlikeRefusal`). */
export function censusOf(json: unknown): CensusReplay {
  const entry = entryOf(json)
  try {
    return { ...entry, lines: linesOf(json) }
  } catch (error) {
    const refused = error instanceof Error ? error.name : 'unknown'
    return { ...entry, refused, byDesign: refused.endsWith('Refusal') }
  }
}
