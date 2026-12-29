// The tracked C files of the direct entry's routine and of the scenery's (#273), read as text: it
// runs in CI, which has no ARM compiler (D7).
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { ORDER_MEMBERS, ROUTINE_STAGES } from '../src/gen5/routine-order.ts'
import { SCENERY_CALLS, SCENERY_MEMBERS, SCENERY_STAGES } from '../src/gen5/scenery-order.ts'
import { GEN5_PATHS } from './gen5-paths.ts'
import {
  cDefines,
  checkOrderMembers,
  cStructMembers,
  LITERAL_BOUND,
  literalsAbove,
} from './gen5-routine-text.ts'

const SOURCE = readFileSync(GEN5_PATHS.routineSource, 'utf8')

const camel = (name: string) =>
  name.toLowerCase().replace(/_([a-z])/g, (_all, letter: string) => letter.toUpperCase())

describe('rom/gen5/routine.c', () => {
  it("declares the order block's members as the TypeScript list does", () => {
    const members = cStructMembers(SOURCE, 'OrderBlock')
    expect(members).toEqual([...ORDER_MEMBERS])
    expect(() => {
      checkOrderMembers(members, ORDER_MEMBERS)
    }).not.toThrow()
  })

  it('fails on a member added in C alone', () => {
    const added = SOURCE.replace('    u32 setup;\n', '    u32 setup;\n    u32 cheer;\n')
    expect(() => {
      checkOrderMembers(cStructMembers(added, 'OrderBlock'), ORDER_MEMBERS)
    }).toThrow(/cheer/)
  })

  it("switches both displays on at the go, before the music and the battle's proc", () => {
    const main = SOURCE.slice(SOURCE.indexOf('BOOL RoutineProc_Main('))
    const at = (call: string) => main.indexOf(`order->${call})(`)
    expect(at('enableEngines')).toBeGreaterThan(main.indexOf('order->go == FALSE'))
    expect(at('enableEngines')).toBeLessThan(at('bgmPlay'))
    expect(at('bgmPlay')).toBeLessThan(at('replaceProc'))
  })

  it('gives each stage the value the TypeScript side reads', () => {
    const stages = Object.fromEntries(
      Object.entries(cDefines(SOURCE, 'STAGE_')).map(([name, value]) => [camel(name), value]),
    )
    expect(stages).toEqual(ROUTINE_STAGES)
  })

  it(`holds no number of the game: no literal at or above ${String(LITERAL_BOUND)}`, () => {
    expect(literalsAbove(SOURCE, LITERAL_BOUND)).toEqual([])
  })

  it('includes no header', () => {
    expect(SOURCE).not.toMatch(/^\s*#\s*include/m)
  })
})

const SCENERY = readFileSync(GEN5_PATHS.scenerySource, 'utf8')

describe('rom/gen5/scenery.c', () => {
  // Scene: the page writes the block by the TypeScript list, and the routine calls through it. A
  // member in another place would call another function of the game.
  it("declares the order block's members as the TypeScript list does", () => {
    expect(cStructMembers(SCENERY, 'SceneryBlock')).toEqual([...SCENERY_MEMBERS])
  })

  it('fails on a member added in C alone', () => {
    const added = SCENERY.replace('    u32 season;\n', '    u32 season;\n    u32 cheer;\n')
    expect(() => {
      checkOrderMembers(cStructMembers(added, 'SceneryBlock'), SCENERY_MEMBERS)
    }).toThrow(/cheer/)
  })

  it('calls the game through every call word of the block, and through no other', () => {
    const called = [...SCENERY.matchAll(/\(\(\w+Func\)order->(\w+)\)\(/g)].map(([, name]) => name)
    expect(new Set(called)).toEqual(new Set(Object.keys(SCENERY_CALLS)))
  })

  it('gives each stage the value the TypeScript side reads', () => {
    const stages = Object.fromEntries(
      Object.entries(cDefines(SCENERY, 'STAGE_')).map(([name, value]) => [camel(name), value]),
    )
    expect(stages).toEqual(SCENERY_STAGES)
  })

  // Scene: a change at the open menu. TRUE would tell the client that its command is over.
  it('returns FALSE to the client from its first frame to its last', () => {
    const run = SCENERY.slice(SCENERY.indexOf('BOOL Scenery_Run('))
    const returns = [...run.matchAll(/\breturn (\w+);/g)].map(([, value]) => value)
    expect(new Set(returns)).toEqual(new Set(['FALSE']))
  })

  // The darkest level of the DS's blend and a halfword's bits are 16, so the bound is above it.
  it('holds no number of the game: no hexadecimal one and no literal above 31', () => {
    expect(SCENERY).not.toMatch(/\b0[xX]/)
    expect(literalsAbove(SCENERY, 32)).toEqual([])
  })

  it('includes no header', () => {
    expect(SCENERY).not.toMatch(/^\s*#\s*include/m)
  })
})
