// The sets of the Gen 3 backend's lines that follow a marker of the pinned tree, read from the
// tree and compared by @pkmn's names (U6 of #127's review). The files are read in place and nothing
// of them is written anywhere; each block skips without the tree.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { Dex } from '@pkmn/dex'
import { describe, expect, it } from 'vitest'

import { ACQUIRED, EJECTS, TERRAIN_SETTERS } from '../src/gen3/text/phrases-items.ts'
import { THIRD_TYPE_MOVES } from '../src/gen3/text/phrases-types.ts'
import { saysAllStatsUp } from '../src/gen3/text/phrases-z.ts'
import { readerTree } from './rom-paths.ts'

const TREE = readerTree()
const MOVES_FILE = join(TREE, 'src', 'data', 'moves_info.h')
const ABILITIES_FILE = join(TREE, 'src', 'data', 'abilities.h')
const UTIL_FILE = join(TREE, 'src', 'battle_util.c')
const ITEMS_FILE = join(TREE, 'src', 'data', 'items.h')
const SCRIPTS_FILE = join(TREE, 'data', 'battle_scripts_1.s')

/** The entries `[NAME] = { ... }` of a table in `source`, each as its constant and its text. */
function entries(source: string, prefix: string): [string, string][] {
  const heads = [...source.matchAll(new RegExp(String.raw`\[(${prefix}_\w+)\]\s*=\s*\{`, 'g'))]
  return heads.map((head, at) => [
    head[1] ?? '',
    source.slice(head.index, heads[at + 1]?.index ?? source.length),
  ])
}

/** The name an entry gives itself, as written in the C file. */
const nameOf = (entry: string) =>
  /\.name\s*=\s*(?:_|COMPOUND_STRING|ITEM_NAME)\("([^"]*)"\)/.exec(entry)?.[1]

/**
 * The id @pkmn's dex gives a move, ability or item of that name, of any generation, since Gen 9 left
 * Trick-or-Treat out; it fails on a name the dex lacks.
 */
function pkmnId(kind: 'moves' | 'abilities' | 'items', name: string | undefined): string {
  const found = Dex[kind].get(name ?? '')
  expect(found.exists, `${String(name)} in @pkmn's ${kind}`).toBe(true)
  return found.id
}

describe.skipIf(!existsSync(MOVES_FILE))('the moves that say an added type (pinned tree)', () => {
  it('are the moves of EFFECT_THIRD_TYPE in moves_info.h', () => {
    const third = entries(readFileSync(MOVES_FILE, 'utf8'), 'MOVE')
      .filter(([, entry]) => /\.effect\s*=\s*EFFECT_THIRD_TYPE\s*,/.test(entry))
      .map(([, entry]) => pkmnId('moves', nameOf(entry)))
    expect(third.length).toBeGreaterThan(0)
    expect(new Set(third)).toEqual(THIRD_TYPE_MOVES)
  })
})

// `SetZEffect` says STRINGID_ZMOVEALLSTATSUP for Z_EFFECT_ALL_STATS_UP_1 alone (#131, plan D7).
describe.skipIf(!existsSync(MOVES_FILE))('the Z-Moves that raise every stat (pinned tree)', () => {
  it('are the moves of Z_EFFECT_ALL_STATS_UP_1 in moves_info.h', () => {
    const allStats = entries(readFileSync(MOVES_FILE, 'utf8'), 'MOVE')
      .filter(([, entry]) =>
        /\.zMove\s*=\s*\{\s*\.effect\s*=\s*Z_EFFECT_ALL_STATS_UP_1\s*\}/.test(entry),
      )
      .map(([, entry]) => pkmnId('moves', nameOf(entry)))
    const said = Dex.moves.all().filter((move) => saysAllStatsUp(move.name))
    expect(allStats.length).toBeGreaterThan(0)
    expect(new Set(said.map((move) => move.id))).toEqual(new Set(allStats))
  })
})

// `BattleScript_EjectItemActivates` serves both hold effects (#131, plan D12).
describe.skipIf(!existsSync(ITEMS_FILE))(
  'the items that switch their holder out (pinned tree)',
  () => {
    it('are the items of HOLD_EFFECT_EJECT_BUTTON and HOLD_EFFECT_EJECT_PACK in items.h', () => {
      const ejects = entries(readFileSync(ITEMS_FILE, 'utf8'), 'ITEM')
        .filter(([, entry]) => /\.holdEffect\s*=\s*HOLD_EFFECT_EJECT_(BUTTON|PACK)\s*,/.test(entry))
        .map(([, entry]) => pkmnId('items', nameOf(entry)))
      expect(ejects.length).toBeGreaterThan(1)
      expect(new Set(ejects)).toEqual(EJECTS)
    })
  },
)

/** The `case ABILITY_*:` labels of the switch arm that holds the line `at`. */
function caseLabels(lines: readonly string[], at: number): string[] {
  const label = /^\s*case (ABILITY_\w+):\s*$/
  let start = at
  while (start > 0 && !label.test(lines[start] ?? '')) start--
  const labels: string[] = []
  for (let line = start; line >= 0 && label.test(lines[line] ?? ''); line--) {
    labels.unshift(label.exec(lines[line] ?? '')?.[1] ?? '')
  }
  return labels
}

describe.skipIf(!existsSync(UTIL_FILE) || !existsSync(ABILITIES_FILE))(
  'the abilities that say the acquired line (pinned tree)',
  () => {
    it('are the abilities whose arm in battle_util.c calls BattleScript_MummyActivates', () => {
      const lines = readFileSync(UTIL_FILE, 'utf8').split('\n')
      const calls = lines.flatMap((line, at) =>
        line.includes('BattleScriptCall(BattleScript_MummyActivates)') ? [at] : [],
      )
      expect(calls.length).toBeGreaterThan(0)
      const named = new Map(entries(readFileSync(ABILITIES_FILE, 'utf8'), 'ABILITY'))
      const acquired = calls
        .flatMap((at) => caseLabels(lines, at))
        .map((label) => pkmnId('abilities', nameOf(named.get(label) ?? '')))
      expect(new Set(acquired)).toEqual(ACQUIRED)
    })
  },
)

/** The first `printstring` of the battle script `name` in `source`, battle_scripts_1.s. */
function firstPrint(source: string, name: string): string | undefined {
  const start = source.indexOf(`\n${name}::\n`)
  expect(start, `${name} in battle_scripts_1.s`).toBeGreaterThanOrEqual(0)
  const body = source.slice(start, source.indexOf('\n\n', start + 1))
  return /\bprintstring (STRINGID_\w+)/.exec(body)?.[1]
}

// Each arm of battle_util.c that starts a terrain calls its script right after
// `TryChangeBattleTerrain`; a script whose line is no STRINGID_TERRAINBECOMES* says the
// ability's own (#131, review U2).
describe.skipIf(!existsSync(UTIL_FILE) || !existsSync(SCRIPTS_FILE) || !existsSync(ABILITIES_FILE))(
  'the abilities that say a line of their own as they start a terrain (pinned tree)',
  () => {
    it("are the arms of battle_util.c whose terrain script prints the ability's own line", () => {
      const lines = readFileSync(UTIL_FILE, 'utf8').split('\n')
      const scripts = readFileSync(SCRIPTS_FILE, 'utf8')
      const named = new Map(entries(readFileSync(ABILITIES_FILE, 'utf8'), 'ABILITY'))
      const calls = lines.flatMap((line, at) => {
        if (!/\bTryChangeBattleTerrain\((?!enum)/.test(line)) return []
        const next = lines.slice(at, at + 4).join('\n')
        const script = /BattleScriptCall\((BattleScript_\w+)\)/.exec(next)?.[1]
        expect(script, `the script after battle_util.c line ${String(at + 1)}`).toBeDefined()
        return caseLabels(lines, at).map((label) => [label, script ?? ''] as const)
      })
      expect(calls.length).toBeGreaterThan(4)
      const own = calls.flatMap(([label, script]) => {
        const line = firstPrint(scripts, script)
        expect(line, `the line of ${script}`).toBeDefined()
        if (line === undefined || line.startsWith('STRINGID_TERRAINBECOMES')) return []
        return [[pkmnId('abilities', nameOf(named.get(label) ?? '')), line] as const]
      })
      const ours = Object.entries(TERRAIN_SETTERS).map(
        ([id, template]) => [id, template.id] as const,
      )
      expect(new Map(ours)).toEqual(new Map(own))
    })
  },
)

/** The body of the C function `name` in `source`, up to the first closing brace in column 0. */
function functionBody(source: string, name: string): string {
  const start = source.search(new RegExp(String.raw`^\w[^\n]*\b${name}\(`, 'm'))
  expect(start, `${name} in battle_util.c`).toBeGreaterThanOrEqual(0)
  return source.slice(start, source.indexOf('\n}', start))
}

// SILENT_ACTS has no marker of its own in the tree: its reason is a function that prints nothing.
describe.skipIf(!existsSync(UTIL_FILE))('the silent end of Mimicry (pinned tree)', () => {
  it('restores the types in TryToRevertMimicryAndFlags with no script and no message', () => {
    const body = functionBody(readFileSync(UTIL_FILE, 'utf8'), 'TryToRevertMimicryAndFlags')
    expect(body).toContain('RESTORE_BATTLER_TYPE')
    expect(body).not.toMatch(/BattleScript|STRINGID_|PrepareString/)
  })
})
