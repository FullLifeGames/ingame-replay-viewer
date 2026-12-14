// The blocks that play Protect's shield and line hold against the pinned tree (#203): the family of
// `BattleScript_TargetProtected` is the one `GetProtectType` counts (battle_util.c): the protections
// of a side (`PROTECT_TYPE_SIDE`) and the single ones, which Showdown logs as Protect. The tree's
// file is read in place and nothing of it is written anywhere; the block skips without the tree.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { isProtecting, SIDE_PROTECTIONS } from '../src/gen3/text/phrases-turn.ts'
import { readerTree } from './rom-paths.ts'

const FILE = join(readerTree(), 'src', 'battle_util.c')

/** The methods that `GetProtectType` answers `type` for, as the ids of the moves that set them. */
function methodsOf(source: string, type: string): string[] {
  const body = /enum ProtectType GetProtectType\([^)]*\)\s*\{([\s\S]*?)\n\}/.exec(source)?.[1] ?? ''
  const group = new RegExp(`((?:\\s*case PROTECT_\\w+:)+)\\s*return ${type};`).exec(body)?.[1] ?? ''
  return [...group.matchAll(/case PROTECT_(\w+):/g)].map((found) =>
    (found[1] ?? '').toLowerCase().replaceAll('_', ''),
  )
}

describe.skipIf(!existsSync(FILE))('the protect family (pinned tree)', () => {
  const source = existsSync(FILE) ? readFileSync(FILE, 'utf8') : ''

  it('names the same side protections as GetProtectType', () => {
    expect([...SIDE_PROTECTIONS].sort()).toEqual(methodsOf(source, 'PROTECT_TYPE_SIDE').sort())
  })

  it('counts Protect itself and every side protection as a block that plays the shield', () => {
    expect(methodsOf(source, 'PROTECT_TYPE_SINGLE')).toContain('normal')
    for (const name of ['Protect', 'Max Guard', ...SIDE_PROTECTIONS]) {
      expect(isProtecting({ name, kind: 'move' })).toBe(true)
    }
    expect(isProtecting({ name: 'Safeguard', kind: 'move' })).toBe(false)
  })
})
