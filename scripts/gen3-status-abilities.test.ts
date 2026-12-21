// Every ability that the pinned tree sends down BattleScript_AbilityStatusEffect opens its pop-up
// over the status that the log names it for (#224). The abilities are read from the C, so an arm
// the expansion adds fails here by its name; no list of them stands in this file. The file is read
// in place, and the block skips without the tree.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { toID } from '@pkmn/dex'
import { describe, expect, it } from 'vitest'

import abilityTable from '../src/gen3/tables/abilities.json'
import { abilityOf } from '../src/gen3/tables/lookup.ts'
import { translate } from '../src/gen3/translate/index.ts'
import { buildBattleScript } from '../src/script/build.ts'
import { armsHolding } from './gen3-pop-up-senders.ts'
import { readerTree } from './rom-paths.ts'

const BATTLE_UTIL = join(readerTree(), 'src', 'battle_util.c')

const ABILITY_IDS: ReadonlyMap<string, string> = new Map(
  Object.entries(abilityTable).map(([constant, [, name]]) => [constant, toID(String(name))]),
)

/** The first ABILITY op of a status that `name`, on the far side's Pokémon, gives the near one. */
function popUpOf(name: string) {
  const log = [
    '|gen|9',
    '|player|p1|Alice|1|',
    '|player|p2|Bob|2|',
    '|teamsize|p1|6',
    '|teamsize|p2|6',
    '|start',
    '|switch|p1a: Dugtrio|Dugtrio, M|100/100',
    '|switch|p2a: Tyranitar|Tyranitar, M|100/100',
    `|-status|p1a: Dugtrio|par|[from] ability: ${name}|[of] p2a: Tyranitar`,
  ]
  const { instructions } = translate(buildBattleScript(`${log.join('\n')}\n`))
  return instructions.map(({ instruction }) => instruction).find(({ op }) => op === 'ability')
}

describe.skipIf(!existsSync(BATTLE_UTIL))('the abilities that give a status (pinned tree)', () => {
  it('each open their pop-up over the status that the log names them for', () => {
    const senders = armsHolding(
      readFileSync(BATTLE_UTIL, 'utf8'),
      'BattleScriptCall(BattleScript_AbilityStatusEffect)',
    )
    expect(senders).not.toEqual([])
    const broken = senders.filter((constant) => {
      const name = ABILITY_IDS.get(constant) ?? constant
      const up = popUpOf(name)
      return up?.op !== 'ability' || up.ability !== abilityOf(name).number || up.side !== 'far'
    })
    expect(broken).toEqual([])
  })
})
