// The confusion animation's place (#198): in the pinned tree's `BattleScript_MoveUsedIsConfused`
// the animation follows the line and its wait; in `BattleScript_ConfusionAfterRampage` it comes
// first. `src/gen3/translate/confusion.ts` plays both in that order. The file is read in place and
// nothing of it is written anywhere; the block skips without the tree.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { readerTree } from './rom-paths.ts'

const SCRIPTS_FILE = join(readerTree(), 'data', 'battle_scripts_1.s')

const ANIMATION = 'volatileanimation BS_ATTACKER, VOLATILE_CONFUSION'
const FATIGUE_ANIMATION = 'volatileanimation BS_SCRIPTING, VOLATILE_CONFUSION'

/** The commands of the script `label`, trimmed, up to the next global label, without comments. */
function commandsOf(source: string, label: string): string[] {
  const lines = source.split('\n').map((line) => line.replace(/@.*$/, '').trim())
  const start = lines.indexOf(`${label}::`)
  if (start === -1) return []
  const rest = lines.slice(start + 1)
  const end = rest.findIndex((line) => /^\w+::$/.test(line))
  return (end === -1 ? rest : rest.slice(0, end)).filter((line) => line !== '')
}

describe('the commands of a script, read from its text', () => {
  const source = 'A::\n\tx @ note\n\n\ty\nB::\n\tz\n'

  it('stops at the next global label and drops comments and blank lines', () => {
    expect(commandsOf(source, 'A')).toEqual(['x', 'y'])
    expect(commandsOf(source, 'C')).toEqual([])
  })
})

describe.skipIf(!existsSync(SCRIPTS_FILE))('the confusion animation (pinned tree)', () => {
  const source = existsSync(SCRIPTS_FILE) ? readFileSync(SCRIPTS_FILE, 'utf8') : ''

  it("plays each turn's animation after the line and its wait", () => {
    const commands = commandsOf(source, 'BattleScript_MoveUsedIsConfused')
    expect(commands.slice(0, 3)).toEqual([
      'printstring STRINGID_PKMNISCONFUSED',
      'waitmessage B_WAIT_TIME_LONG',
      ANIMATION,
    ])
  })

  it("plays a rampage's animation before the fatigue line", () => {
    const commands = commandsOf(source, 'BattleScript_ConfusionAfterRampage')
    expect(commands.slice(0, 2)).toEqual([
      FATIGUE_ANIMATION,
      'printstring STRINGID_PKMNFATIGUECONFUSION',
    ])
  })
})
