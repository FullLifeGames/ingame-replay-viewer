// The commands each script runs behind its pop-up (#228) hold against the pinned tree: the rows of
// `translate/pop-up-tail.ts`, the jumps of a primal weather's refusal, and no command for a plain
// line, a drain and a form change. The file is read in place; the block skips without the tree.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { EXTRAS, PRIMAL_JUMPS } from '../src/gen3/translate/pop-up-tail.ts'
import { commandsAfterPopUp } from './gen3-pop-up-lead.ts'
import { readerTree } from './rom-paths.ts'

const SCRIPTS_FILE = join(readerTree(), 'data', 'battle_scripts_1.s')

/** The command that each row's pop-up is followed by. */
const SHOWN: Readonly<Record<string, RegExp>> = {
  BattleScript_WeatherAbilityActivates: /^printfromtable/,
  // The command after `trystatchanges`, which runs the pause of an ability that keeps the stat.
  BattleScript_IntimidateActivates: /^destroyabilitypopup/,
  BattleScript_FriskActivates: /^tryfriskmessage/,
  BattleScript_MagicianActivates: /^playanimation/,
  // The `goto` to `BattleScript_DoesntAffectTargetAtkString`, which pauses.
  BattleScript_ImmunityProtected: /^pause/,
}

describe.skipIf(!existsSync(SCRIPTS_FILE))('the commands behind a pop-up (pinned tree)', () => {
  const source = existsSync(SCRIPTS_FILE) ? readFileSync(SCRIPTS_FILE, 'utf8') : ''

  it.each(EXTRAS)('runs $commands before what $script shows', ({ script, commands }) => {
    expect(commandsAfterPopUp(source, script, SHOWN[script] ?? /^$/)).toBe(commands)
  })

  it.each([
    ['harshSun', 'B_WEATHER_SUN_PRIMAL'],
    ['heavyRain', 'B_WEATHER_RAIN_PRIMAL'],
    ['strongWinds', 'B_WEATHER_STRONG_WINDS'],
  ] as const)('jumps to the line of %s as the script orders it', (weather, constant) => {
    const before = commandsAfterPopUp(
      source,
      'BattleScript_BlockedByPrimalWeather',
      new RegExp(`^jumpifhalfword .*${constant},`),
    )
    expect(PRIMAL_JUMPS[weather]).toBe(typeof before === 'number' ? before + 1 : before)
  })

  it.each([
    ['BattleScript_SwitchInAbilityMsg', /^printfromtable/],
    ['BattleScript_SolarPowerActivates', /^healthbarupdate/],
    ['BattleScript_AbilityStatChange', /^trystatchanges/],
    ['BattleScript_PowerConstruct', /^handleformchange/],
    ['BattleScript_BattlerFormChange', /^flushtextbox/],
    ['BattleScript_BattlerFormChangeDisguise', /^pause/],
  ])('runs nothing before what %s shows', (script, shown) => {
    expect(commandsAfterPopUp(source, script, shown)).toBe(0)
  })
})
