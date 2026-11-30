// The pause before an ability pop-up holds against the pinned tree (#134, plan §2): each script
// of the table in pop-up-wait.ts pauses its wait before its first pop-up in battle_scripts_1.s,
// after the script's last visible instruction or label, and the scripts the other pop-ups of the
// test replays run pause there not at all. The file is read in place and nothing of it is written
// anywhere; the block skips without the tree.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import type { Wait } from '../src/gen3/stream/instructions.ts'
import { POP_UP_WAITS } from '../src/gen3/translate/pop-up-wait.ts'
import { readerTree } from './rom-paths.ts'

const SCRIPTS_FILE = join(readerTree(), 'data', 'battle_scripts_1.s')

/**
 * The scripts that the test replays' other pop-ups run (plan §0): Intimidate, Poison Heal,
 * the switch-in lines (Pressure, Mold Breaker, Teravolt, Neutralizing Gas), the Ruin abilities,
 * Iron Barbs and Rough Skin, the stat raises (Beast Boost, Dauntless Shield, Speed Boost) and
 * Cursed Body.
 */
const AT_ONCE = [
  'BattleScript_IntimidateActivates',
  'BattleScript_PoisonHealActivates',
  'BattleScript_SwitchInAbilityMsg',
  'BattleScript_RuinAbilityActivates',
  'BattleScript_RoughSkinActivates',
  'BattleScript_AbilityStatChange',
  'BattleScript_CursedBodyActivates',
]

const POP_UP = /^(?:call BattleScript_AbilityPopUp\w*|showabilitypopup)$/
const LABEL = /^\w+::?$/
/** An instruction that shows something or leaves the script, so no pause before it holds a pop-up. */
const SHOWS = /^(?:print\w*|playanimation\w*|\w*animation|flushtextbox|call|goto|return|end\d?)\b/

/** The script's lines from `label` on, trimmed, without blank lines and comments. */
function scriptFrom(source: string, label: string): string[] | undefined {
  const lines = source.split('\n').map((line) => line.replace(/@.*$/, '').trim())
  const start = lines.indexOf(`${label}::`)
  return start === -1 ? undefined : lines.slice(start + 1).filter((line) => line !== '')
}

/**
 * The instructions between the first pop-up of `label` and the script's previous visible
 * instruction or label, none where the pop-up comes first, or what keeps the script from having
 * one. A pause anywhere in them holds the pop-up back.
 */
function beforePopUp(source: string, label: string): { before: string[] } | { broken: string } {
  const lines = scriptFrom(source, label)
  if (lines === undefined) return { broken: 'battle_scripts_1.s does not define it' }
  const end = lines.findIndex((line) => LABEL.test(line) || POP_UP.test(line))
  if (end === -1 || !POP_UP.test(lines[end] ?? '')) {
    return { broken: 'shows no pop-up before its next label' }
  }
  const lead = lines.slice(0, end)
  const shown = lead.findLastIndex((line) => SHOWS.test(line))
  return { before: lead.slice(shown + 1) }
}

/** What breaks the rule that `label` pauses `wait` (none where undefined) before its pop-up. */
function brokenRule(source: string, label: string, wait: Wait | undefined): string | undefined {
  const found = beforePopUp(source, label)
  if ('broken' in found) return found.broken
  const pauses = found.before.filter((line) => line.startsWith('pause '))
  if (wait === undefined) {
    return pauses.length > 0 ? `"${pauses.join('; ')}" stands before its pop-up` : undefined
  }
  const expected = `pause B_WAIT_TIME_${wait.toUpperCase()}`
  if (pauses.join() === expected) return undefined
  return pauses.length === 0
    ? `no pause stands before its pop-up, not "${expected}"`
    : `"${pauses.join('; ')}" stands before its pop-up, not "${expected}"`
}

describe.skipIf(!existsSync(SCRIPTS_FILE))(
  'the pause before an ability pop-up (pinned tree)',
  () => {
    it('stands before the first pop-up of each script that pauses', () => {
      const source = readFileSync(SCRIPTS_FILE, 'utf8')
      const broken = Object.entries(POP_UP_WAITS).flatMap(([label, { wait }]) => {
        const rule = brokenRule(source, label, wait)
        return rule === undefined ? [] : [`${label}: ${rule}`]
      })
      expect(broken).toEqual([])
    })

    it("stands before none of the other test replays' pop-ups", () => {
      const source = readFileSync(SCRIPTS_FILE, 'utf8')
      const broken = AT_ONCE.flatMap((label) => {
        const rule = brokenRule(source, label, undefined)
        return rule === undefined ? [] : [`${label}: ${rule}`]
      })
      expect(broken).toEqual([])
    })
  },
)
