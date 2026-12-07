// The lines the census's rests name (#171) hold against the scripts that print them: each
// template's string is the first one its script prints, and each terrain's block sits at its
// place in `gTerrainPreventsStringIds`. Magma Storm's trap is held by `gen3-traps.test.ts`. The
// files are read in place and nothing of them is written anywhere; the block skips without the
// tree.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { ABILITY_TEMPLATES } from '../src/gen3/text/phrases-abilities.ts'
import { EFFECT_TEMPLATES } from '../src/gen3/text/phrases-effects.ts'
import { FIELD_TEMPLATES } from '../src/gen3/text/phrases-field.ts'
import { HP_TEMPLATES } from '../src/gen3/text/phrases-hp.ts'
import { STATUS_TEMPLATES } from '../src/gen3/text/phrases-status.ts'
import type { AnyTemplate } from '../src/gen3/text/template.ts'
import { readerTree } from './rom-paths.ts'

const TREE = readerTree()
const MESSAGES = join(TREE, 'src', 'battle_message.c')
const SCRIPTS = join(TREE, 'data', 'battle_scripts_1.s')

/** The string ID that the script at `label` prints first, by `printstring`. */
function firstPrint(source: string, label: string): string | undefined {
  const start = source.indexOf(`\n${label}::\n`)
  if (start === -1) return undefined
  return /printstring (STRINGID_\w+)/.exec(source.slice(start))?.[1]
}

/** The rows of `gTerrainPreventsStringIds` as [B_MSG_TERRAINPREVENTS_* suffix, string ID]. */
function terrainPrevents(source: string): [string, string][] {
  const body = /gTerrainPreventsStringIds\[\]\s*=\s*\{([^}]*)\}/.exec(source)?.[1] ?? ''
  const rows = body.matchAll(/\[B_MSG_TERRAINPREVENTS_(\w+)\]\s*=\s*(STRINGID_\w+)/g)
  return [...rows].map(([, terrain = '', id = '']) => [terrain, id])
}

const SCRIPT_LINES: readonly (readonly [string, AnyTemplate])[] = [
  ['BattleScript_PoltergeistMessage', EFFECT_TEMPLATES.poltergeist],
  ['BattleScript_MoveEffectSmackDown', EFFECT_TEMPLATES.fellDown],
  ['BattleScript_RecoilIfMiss', HP_TEMPLATES.crashed],
  ['BattleScript_EffectIonDeluge', FIELD_TEMPLATES.ionDeluge],
  ['BattleScript_MoveEffectIonDeluge', FIELD_TEMPLATES.ionDeluge],
  ['BattleScript_ConfusionAfterRampage', STATUS_TEMPLATES.fatigue],
  ['BattleScript_ThrashConfuses', STATUS_TEMPLATES.fatigue],
  ['BattleScript_MistyTerrainPrevents', FIELD_TEMPLATES.mistyTerrainBlock],
  ['BattleScript_ElectricTerrainPrevents', FIELD_TEMPLATES.electricTerrainBlock],
  ['BattleScript_MoveUsedPsychicTerrainPrevents', FIELD_TEMPLATES.psychicTerrainBlock],
  ['BattleScript_ImposterActivates', ABILITY_TEMPLATES.imposter],
  ['BattleScript_HadronEngineActivatesInTerrain', ABILITY_TEMPLATES.hadronEngineInTerrain],
  ['BattleScript_OrichalcumPulseActivatesInSun', ABILITY_TEMPLATES.orichalcumPulseInSun],
]

describe('the readers of the scripts', () => {
  it('read the first string a script prints, past a call', () => {
    const source = '\nBattleScript_A::\n\tcall BattleScript_B\n\tprintstring STRINGID_X\n'
    expect(firstPrint(source, 'BattleScript_A')).toBe('STRINGID_X')
    expect(firstPrint(source, 'BattleScript_C')).toBeUndefined()
  })

  it("read the terrains' rows of the block table", () => {
    const source = [
      'const u16 gTerrainPreventsStringIds[] =',
      '{',
      '    [B_MSG_TERRAINPREVENTS_MISTY]    = STRINGID_MISTYTERRAINPREVENTS,',
      '};',
    ].join('\n')
    expect(terrainPrevents(source)).toEqual([['MISTY', 'STRINGID_MISTYTERRAINPREVENTS']])
  })
})

describe.skipIf(!existsSync(SCRIPTS))('the lines the rests name in the pinned tree', () => {
  it.each(SCRIPT_LINES)('%s prints the template first', (label, template) => {
    expect(firstPrint(readFileSync(SCRIPTS, 'utf8'), label)).toBe(template.id)
  })

  it("print each terrain's block from its row of gTerrainPreventsStringIds", () => {
    const rows = terrainPrevents(readFileSync(MESSAGES, 'utf8'))
    expect(rows).toEqual([
      ['MISTY', FIELD_TEMPLATES.mistyTerrainBlock.id],
      ['ELECTRIC', FIELD_TEMPLATES.electricTerrainBlock.id],
      ['PSYCHIC', FIELD_TEMPLATES.psychicTerrainBlock.id],
    ])
  })
})
