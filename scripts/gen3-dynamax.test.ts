// A Dynamax's lines hold against the pinned tree (#135, plan D3 and D4).
// `BattleScript_DynamaxBegins` empties the text box and says the two lines of `phrases-dynamax.ts`
// before the switch-in, and its "grew huge" line sits behind the B_SHOW_DYNAMAX_MESSAGE gate,
// which `include/config/battle.h` sets FALSE. `BattleScript_DynamaxEnds` and
// `BattleScript_DynamaxEnds_Ret` empty the text box and say nothing before their `return`. The
// spec reads the files in place and writes nothing of them anywhere; the block skips without the
// tree.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { DYNAMAX_TEMPLATES } from '../src/gen3/text/phrases-dynamax.ts'
import { readerTree } from './rom-paths.ts'

const SCRIPTS_FILE = join(readerTree(), 'data', 'battle_scripts_1.s')
const CONFIG_FILE = join(readerTree(), 'include', 'config', 'battle.h')

const BEGINS = 'BattleScript_DynamaxBegins'
const ENDS = ['BattleScript_DynamaxEnds', 'BattleScript_DynamaxEnds_Ret']
const MESSAGE_GATE = /^jumpifbyteequal B_SHOW_DYNAMAX_MESSAGE, FALSE, \w+$/
const PRINT = /^(?:printstring|printfromtable|printselectionstring)\b/

/** The lines from `label` to the next global label, trimmed, without blanks and comments. */
function scriptOf(source: string, label: string): string[] | undefined {
  const lines = source.split('\n').map((line) => line.replace(/@.*$/, '').trim())
  const start = lines.indexOf(`${label}::`)
  if (start === -1) return undefined
  const rest = lines.slice(start + 1).filter((line) => line !== '')
  const end = rest.findIndex((line) => /^\w+::$/.test(line))
  return end === -1 ? rest : rest.slice(0, end)
}

const printsOf = (lines: readonly string[]) => lines.filter((line) => PRINT.test(line))

/** What breaks the start's rule: its first step, its lines before the switch-in, its gate. */
function beginsBroken(lines: readonly string[]): string[] {
  const broken: string[] = []
  if (lines[0] !== 'flushtextbox') broken.push(`starts with "${lines[0] ?? ''}", not flushtextbox`)
  const switchIn = lines.findIndex((line) => line.startsWith('switchinanim '))
  const gate = lines.findIndex((line) => MESSAGE_GATE.test(line))
  if (switchIn === -1 || gate < switchIn) {
    return [...broken, 'holds no B_SHOW_DYNAMAX_MESSAGE gate after its switch-in']
  }
  const said = printsOf(lines.slice(0, switchIn))
  const ours = Object.values(DYNAMAX_TEMPLATES).map(({ id }) => `printstring ${id}`)
  if (said.join() !== ours.join()) broken.push(`says ${said.join(', ')} before its switch-in`)
  const between = printsOf(lines.slice(switchIn, gate))
  if (between.length > 0) broken.push(`says ${between.join(', ')} ahead of its message gate`)
  return broken
}

/** What breaks an end's rule: it empties the text box and says nothing before its `return`. */
function endBroken(lines: readonly string[]): string[] {
  const back = lines.indexOf('return')
  if (back === -1) return ['holds no return']
  const broken = lines[0] === 'flushtextbox' ? [] : [`starts with "${lines[0] ?? ''}"`]
  const said = printsOf(lines.slice(0, back))
  return said.length === 0 ? broken : [...broken, `says ${said.join(', ')}`]
}

/** Each broken rule of `label`, named by it. */
function brokenOf(source: string, label: string, rule: (lines: readonly string[]) => string[]) {
  const lines = scriptOf(source, label)
  if (lines === undefined) return [`${label}: battle_scripts_1.s does not define it`]
  return rule(lines).map((broken) => `${label}: ${broken}`)
}

describe.skipIf(!existsSync(SCRIPTS_FILE) || !existsSync(CONFIG_FILE))(
  "a Dynamax's lines (pinned tree)",
  () => {
    it('come before the switch-in, with the "grew huge" line behind its gate', () => {
      const source = readFileSync(SCRIPTS_FILE, 'utf8')
      expect(brokenOf(source, BEGINS, beginsBroken)).toEqual([])
    })

    it('stay off in the pinned config', () => {
      const config = readFileSync(CONFIG_FILE, 'utf8')
      const value = /^#define B_SHOW_DYNAMAX_MESSAGE\s+(\w+)/m.exec(config)?.[1]
      expect(value, 'B_SHOW_DYNAMAX_MESSAGE in include/config/battle.h').toBe('FALSE')
    })

    it('hold none at the end', () => {
      const source = readFileSync(SCRIPTS_FILE, 'utf8')
      expect(ENDS.flatMap((label) => brokenOf(source, label, endBroken))).toEqual([])
    })
  },
)
