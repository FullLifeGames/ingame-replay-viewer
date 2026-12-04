// Each Z-Move of @pkmn's Gen 7 data (#132, plan §2) and each Max Move of its Gen 8 data (#136, D7)
// plays an animation script of its own in the pinned tree: the MOVE op plays such a move's
// animation by its number, so its entry in moves_info.h must name a script that
// battle_anim_scripts.s defines and that no other move names. The Max Moves include the G-Max
// Moves. Where labels stand stacked on one script, each move keeps a label of its own and the code
// is shared. The files are read in place and nothing of them is written anywhere; the block skips
// without the tree.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { Dex } from '@pkmn/dex'
import { describe, expect, it } from 'vitest'

import { moveOf, readTable } from '../src/gen3/tables/lookup.ts'
import moveTable from '../src/gen3/tables/moves.json'
import { entries } from './gen3-tree-entries.ts'
import { readerTree } from './rom-paths.ts'

const TREE = readerTree()
const MOVES_FILE = join(TREE, 'src', 'data', 'moves_info.h')
const ANIMS_FILE = join(TREE, 'data', 'battle_anim_scripts.s')

const MOVES = readTable('moves', moveTable)
const Z_MOVES = Dex.forGen(7)
  .moves.all()
  .filter((move) => move.isZ)
const MAX_MOVES = Dex.forGen(8)
  .moves.all()
  .filter((move) => move.isMax)

interface Tree {
  /** The `.battleAnimScript` of each entry of moves_info.h by its constant, if it names one. */
  readonly scripts: ReadonlyMap<string, string | undefined>
  /** battle_anim_scripts.s. */
  readonly anims: string
}

function readTree(): Tree {
  const info = entries(readFileSync(MOVES_FILE, 'utf8'), 'MOVE')
  const scripts = new Map(
    info.map(([constant, entry]) => [constant, /\.battleAnimScript\s*=\s*(\w+)/.exec(entry)?.[1]]),
  )
  return { scripts, anims: readFileSync(ANIMS_FILE, 'utf8') }
}

/**
 * The constants of moves.json with the number: 10,000,000 Volt Thunderbolt has two, and
 * moves_info.h keys its entry by one of them.
 */
const constantsOf = (number: number) =>
  [...MOVES].flatMap(([constant, row]) => (row.number === number ? [constant] : []))

/** The first rule the move `name` breaks in the tree, or undefined where it keeps them all. */
function brokenRule(name: string, tree: Tree): string | undefined {
  const found = moveOf(name)
  if (found.fallback !== undefined) return found.fallback.detail
  const constant = constantsOf(found.number).find((each) => tree.scripts.has(each))
  if (constant === undefined) return 'no constant of its number has an entry in moves_info.h'
  const label = tree.scripts.get(constant)
  if (label === undefined) return `${constant} names no .battleAnimScript`
  if (!new RegExp(String.raw`^${label}::`, 'm').test(tree.anims)) {
    return `battle_anim_scripts.s does not define ${label}`
  }
  const others = [...tree.scripts].flatMap(([each, script]) =>
    script === label && each !== constant ? [each] : [],
  )
  return others.length > 0 ? `${label} is also the script of ${others.join(', ')}` : undefined
}

/** Each of `moves` that breaks a rule in the tree, as "<move>: <rule>". */
const brokenAmong = (moves: readonly { readonly name: string }[], tree: Tree) =>
  moves.flatMap((move) => {
    const rule = brokenRule(move.name, tree)
    return rule === undefined ? [] : [`${move.name}: ${rule}`]
  })

describe.skipIf(!existsSync(MOVES_FILE) || !existsSync(ANIMS_FILE))(
  'the animation of each Z-Move and Max Move (pinned tree)',
  () => {
    it(`is a script of its own for each of the ${String(Z_MOVES.length)} Z-Moves of Gen 7`, () => {
      expect(Z_MOVES.length).toBeGreaterThan(0)
      expect(brokenAmong(Z_MOVES, readTree())).toEqual([])
    })

    it(`is a script of its own for each of the ${String(MAX_MOVES.length)} Max Moves of Gen 8`, () => {
      expect(MAX_MOVES.length).toBeGreaterThan(0)
      expect(brokenAmong(MAX_MOVES, readTree())).toEqual([])
    })
  },
)
