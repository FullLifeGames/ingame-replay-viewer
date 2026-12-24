// The pause before a block line holds against the pinned tree (#198): each row of LINE_PAUSES in
// line-pause.ts names a battle script of battle_scripts_1.s and the instruction that prints its
// line, and the command right before that instruction is `pause B_WAIT_TIME_<wait>`. Yawn's end
// pauses the same way through `BattleScript_TerrainPrevents`. High Jump Kick's crash
// (`BattleScript_RecoilIfMiss`) has no pause before its line, and the stream writes none. Between
// the pause and the line of a block by Protect's family stands the shield (#203). The file
// is read in place and nothing of it is written anywhere; the tree's block skips without the tree.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { WAIT } from '../src/gen3/stream/format.ts'
import { EXIT_PAUSE, TOXIC_DEBRIS_PAUSE } from '../src/gen3/translate/ability-scripts.ts'
import {
  BEHIND_POP_UP,
  LINE_PAUSES,
  type LinePause,
  RESULT_PAUSES,
  SHIELD_BLOCK,
  SUBSTITUTE_PAUSE,
  UNPAUSED_LINES,
  WEATHER_PAUSES,
  YAWN_END_BLOCK,
} from '../src/gen3/translate/line-pause.ts'
import { commandsOf } from './gen3-pop-up-lead.ts'
import { readerTree } from './rom-paths.ts'

const SCRIPTS_FILE = join(readerTree(), 'data', 'battle_scripts_1.s')

const PAUSE = /^pause B_WAIT_TIME_(\w+)$/

/**
 * The wait of the pause right before `print` in `script`, `none` when another command stands
 * there, or what keeps the script from an answer.
 */
function pauseBeforePrint(source: string, script: string, print: string): string {
  const commands = commandsOf(source, script)
  if (commands === undefined) return `battle_scripts_1.s does not define ${script}`
  let at = commands.indexOf(print)
  if (at === -1) return `${script} has no "${print}"`
  // A flag that a script sets between its pause and its line shows nothing.
  while (commands[at - 1]?.startsWith('setmoveresultflags ')) at -= 1
  const name = PAUSE.exec(commands[at - 1] ?? '')?.[1]?.toLowerCase()
  return name ?? 'none'
}

const script = (...lines: string[]) => ['Script::', ...lines, 'Other::', 'end'].join('\n')

describe('the pause before a line, read from a script', () => {
  it.each<[string, string, string]>([
    ['a pause', script('pause B_WAIT_TIME_SHORT', 'printstring X'), 'short'],
    ['a pause of 5 frames', script('pause 5', 'printstring X'), 'none'],
    ['a longer pause', script('pause B_WAIT_TIME_LONG', 'printstring X'), 'long'],
    [
      'a pause past a flag',
      script('pause B_WAIT_TIME_SHORT', 'setmoveresultflags X', 'printstring X'),
      'short',
    ],
    ['a pause past a comment', script('pause B_WAIT_TIME_SHORT @ x', 'printstring X'), 'short'],
    ['no pause', script('waitmessage B_WAIT_TIME_LONG', 'printstring X'), 'none'],
    ['the first command', script('printstring X'), 'none'],
    ['no such line', script('printstring Y'), 'Script has no "printstring X"'],
  ])('reads %s', (_, source, wait) => {
    expect(pauseBeforePrint(source, 'Script', 'printstring X')).toBe(wait)
  })

  it('names a script the file lacks', () => {
    expect(pauseBeforePrint(script('printstring X'), 'Lost', 'printstring X')).toBe(
      'battle_scripts_1.s does not define Lost',
    )
  })
})

/** The rows whose script the tree does not pause as the row says. */
function drift(source: string, rows: readonly LinePause[]): string[] {
  return rows.flatMap((row) => {
    const read = pauseBeforePrint(source, row.script, row.print)
    return read === row.wait ? [] : [`${row.effect}: ${read}, not ${row.wait}`]
  })
}

describe('the lines with no pause before them', () => {
  it("names Shed Tail's line and the revival's (#240)", () => {
    expect(UNPAUSED_LINES.map(({ print }) => print)).toEqual(
      expect.arrayContaining([
        'printstring STRINGID_SHEDITSTAIL',
        'printstring STRINGID_PKMNREVIVEDREADYTOFIGHT',
      ]),
    )
  })
})

describe('the pause before a line (the rows, mutated)', () => {
  const source = script('pause B_WAIT_TIME_SHORT', 'printstring X')
  const row: LinePause = { effect: 'e', script: 'Script', print: 'printstring X', wait: 'short' }

  it('passes a row that matches and fails a row of another wait', () => {
    expect(drift(source, [row])).toEqual([])
    expect(drift(source, [{ ...row, wait: 'long' }])).toEqual(['e: short, not long'])
  })

  it('fails a row for a line the script prints with no pause before it', () => {
    const crash = script('printstring X', 'waitmessage B_WAIT_TIME_LONG')
    expect(drift(crash, [row])).toEqual(['e: none, not short'])
  })

  it('knows every wait of a row by its name in the stream', () => {
    expect(Object.keys(WAIT)).toContain(row.wait)
  })
})

describe.skipIf(!existsSync(SCRIPTS_FILE))('the pause before a line (pinned tree)', () => {
  const source = existsSync(SCRIPTS_FILE) ? readFileSync(SCRIPTS_FILE, 'utf8') : ''

  it('has each row pause before its print, as its wait says', () => {
    expect(drift(source, LINE_PAUSES)).toEqual([])
  })

  it("has each of a primal weather's rows pause before its print (#227)", () => {
    expect(drift(source, Object.values(WEATHER_PAUSES))).toEqual([])
  })

  it('has each row of a move that did nothing pause before its print (#228)', () => {
    expect(drift(source, Object.values(RESULT_PAUSES))).toEqual([])
  })

  it("has Substitute's own line pause as its row says (#240)", () => {
    expect(drift(source, [SUBSTITUTE_PAUSE])).toEqual([])
  })

  it("pauses behind Toxic Debris's pop-up, lays the spikes and prints their line (#240)", () => {
    const { script: label, wait } = TOXIC_DEBRIS_PAUSE
    expect(commandsOf(source, label)?.slice(0, 4)).toEqual([
      'call BattleScript_AbilityPopUp',
      `pause B_WAIT_TIME_${wait.toUpperCase()}`,
      'settoxicspikes BattleScript_ToxicDebrisRet',
      'printstring STRINGID_POISONSPIKESSCATTERED',
    ])
  })

  it("pauses behind Emergency Exit's pop-up, then slides the holder off (#240)", () => {
    const { script: label, wait } = EXIT_PAUSE
    expect(commandsOf(source, label)?.slice(1, 4)).toEqual([
      'call BattleScript_AbilityPopUpScripting',
      `pause B_WAIT_TIME_${wait.toUpperCase()}`,
      'playanimation BS_SCRIPTING, B_ANIM_SLIDE_OFFSCREEN',
    ])
  })

  it('pauses behind the pop-up of an immunity to a status, then prints its line (#228)', () => {
    const { script: label, through, print, wait } = BEHIND_POP_UP
    expect(commandsOf(source, label)).toEqual(['call BattleScript_AbilityPopUp', `goto ${through}`])
    expect(pauseBeforePrint(source, through, print)).toBe(wait)
  })

  it("pauses short before the line of Yawn's end through a terrain", () => {
    expect(pauseBeforePrint(source, YAWN_END_BLOCK.script, YAWN_END_BLOCK.print)).toBe('short')
  })

  it("plays the shield between the pause and the line of a block by Protect's family", () => {
    const { script: label, wait, animation, print } = SHIELD_BLOCK
    expect(commandsOf(source, label)?.slice(0, 4)).toEqual([
      `pause B_WAIT_TIME_${wait.toUpperCase()}`,
      `playanimation BS_SCRIPTING, ${animation}`,
      'waitanimation',
      print,
    ])
  })

  it('fails a row of a longer wait and a row for the crash, so a mutant of the table shows', () => {
    const [first] = LINE_PAUSES
    const [crash] = UNPAUSED_LINES
    if (first === undefined) throw new Error('the table is empty')
    expect(drift(source, [{ ...first, wait: 'long' }])).toHaveLength(1)
    expect(drift(source, [{ ...first, ...crash, wait: 'short' }])).toHaveLength(1)
  })

  it.each(UNPAUSED_LINES)('has no pause before $script\'s "$print"', ({ script: label, print }) => {
    expect(pauseBeforePrint(source, label, print)).toBe('none')
  })
})
