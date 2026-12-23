// The wait after a line holds against the pinned tree (#146, plan §2 "Line waits"): each row of
// LINE_WAITS in line-wait.ts names a battle script of battle_scripts_1.s and the instruction that
// prints its line, and the script waits what the row says after it. `waitmessage B_WAIT_TIME_*`
// gives that wait; a script that shows its next thing with no `waitmessage` before it gives none.
// Every other line keeps PRINT's own B_WAIT_TIME_LONG. The file is read in place and nothing of
// it is written anywhere; the tree's block skips without the tree.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { WAIT } from '../src/gen3/stream/format.ts'
import type { Wait } from '../src/gen3/stream/instructions.ts'
import { LINE_WAITS, type LineWait } from '../src/gen3/translate/line-wait.ts'
import { readerTree } from './rom-paths.ts'

const SCRIPTS_FILE = join(readerTree(), 'data', 'battle_scripts_1.s')

const LABEL = /^(\w+)::?$/
const SCRIPT_START = /^\w+::$/
const GOTO = /^goto (\w+)$/
const WAIT_MESSAGE = /^waitmessage B_WAIT_TIME_(\w+)$/
const SHOWS = /^(?:print\w*|playanimation\w*|\w*animation|flushtextbox|pause|return|end\d?)\b/
const LEAVES = /^(?:call|jump\w*)\b/

/** The script lines of `source`, trimmed, without comments and blank lines. */
const linesOf = (source: string) =>
  source
    .split('\n')
    .map((line) => line.replace(/@.*$/, '').trim())
    .filter((line) => line !== '')

/** Each label of `lines` by the index of its line. */
type Labels = ReadonlyMap<string, number>

const labelsOf = (lines: readonly string[]): Labels =>
  new Map(
    lines.flatMap((line, at) => {
      const label = LABEL.exec(line)?.[1]
      return label === undefined ? [] : [[label, at] as const]
    }),
  )

/** The wait a `waitmessage` line names, if the stream has a name for it. */
function waitOf(line: string): Wait | undefined {
  const name = WAIT_MESSAGE.exec(line)?.[1]?.toLowerCase()
  return name !== undefined && name in WAIT ? (name as Wait) : undefined
}

/** Where `script` prints with `print`, before the next script starts. */
function printAt(lines: readonly string[], start: number, print: string): number | undefined {
  const end = lines.findIndex((line, at) => at > start && SCRIPT_START.test(line))
  const at = lines.slice(start, end === -1 ? undefined : end).indexOf(print)
  return at === -1 ? undefined : start + at
}

/**
 * The verdict on the script line at `at`: the name of the wait it names or shows, what keeps the
 * script from a wait, or the index of the line before the next one to read.
 */
function verdictAt(lines: readonly string[], at: number, labels: Labels): string | number {
  const line = lines[at] ?? 'end'
  const wait = waitOf(line)
  if (wait !== undefined) return wait
  if (SHOWS.test(line)) return 'none'
  if (LEAVES.test(line)) return `"${line}" stands after its line`
  const target = GOTO.exec(line)?.[1]
  if (target === undefined) return at
  return labels.get(target) ?? `battle_scripts_1.s does not define ${target}`
}

/**
 * The name of the wait `script` makes after the line it prints with `print`, following `goto`, or
 * what keeps it from a wait: a call or a branch before the next thing it shows, or a label the
 * file lacks.
 */
function waitAfter(source: string, script: string, print: string): string {
  const lines = linesOf(source)
  const labels = labelsOf(lines)
  const start = labels.get(script)
  if (start === undefined) return `battle_scripts_1.s does not define ${script}`
  let at: number | undefined = printAt(lines, start, print)
  if (at === undefined) return `${script} has no "${print}"`
  for (let budget = lines.length; budget > 0; budget -= 1) {
    const verdict = verdictAt(lines, at + 1, labels)
    if (typeof verdict === 'string') return verdict
    at = verdict
  }
  return 'loops after its line'
}

const script = (...lines: string[]) => ['Script::', ...lines, 'Other::', 'end'].join('\n')

describe('the wait after a line, read from a script', () => {
  it.each<[string, string, string]>([
    ['a waitmessage', script('printstring X', 'waitmessage B_WAIT_TIME_MED'), 'med'],
    [
      'an animation after waitstate',
      script('printstring X', 'waitstate', 'playanimation 1'),
      'none',
    ],
    [
      'a goto and a label',
      script('printstring X', 'goto L', 'L:', 'waitmessage B_WAIT_TIME_LONG'),
      'long',
    ],
    ['a call', script('printstring X', 'call Other'), '"call Other" stands after its line'],
    [
      'a branch',
      script('printstring X', 'jumpifbyte 1, L'),
      '"jumpifbyte 1, L" stands after its line',
    ],
    ['no such line', script('printstring Y', 'end'), 'Script has no "printstring X"'],
  ])('reads %s', (_, source, wait) => {
    expect(waitAfter(source, 'Script', 'printstring X')).toBe(wait)
  })
})

/**
 * Lines the translate leaves at PRINT's own wait: the weather of each turn and the second Tera
 * line wait B_WAIT_TIME_LONG after them.
 */
const LONG = [
  ['BattleScript_WeatherContinues', 'printfromtable gWeatherTurnStringIds'],
  ['BattleScript_Terastallization', 'printstring STRINGID_PKMNTERASTALLIZEDINTO'],
  ['BattleScript_PrimalWeatherBlocksMove', 'printfromtable gPrimalWeatherBlocksStringIds'],
  [
    'BattleScript_ExtremelyHarshSunlightWasNotLessened',
    'printstring STRINGID_EXTREMELYHARSHSUNLIGHTWASNOTLESSENED',
  ],
  ['BattleScript_NoReliefFromHeavyRain', 'printstring STRINGID_NORELIEFROMHEAVYRAIN'],
  ['BattleScript_MysteriousAirCurrentBlowsOn', 'printstring STRINGID_MYSTERIOUSAIRCURRENTBLOWSON'],
  ['BattleScript_AttackWeakenedByStrongWinds', 'printstring STRINGID_ATTACKWEAKENEDBSTRONGWINDS'],
] as const

describe.skipIf(!existsSync(SCRIPTS_FILE))('the wait after a line (pinned tree)', () => {
  it("gives each row the wait its script makes after the line, and no row PRINT's own", () => {
    const source = readFileSync(SCRIPTS_FILE, 'utf8')
    const rows: [string, LineWait][] = Object.entries(LINE_WAITS)
    const drift = rows.flatMap(([name, row]) => {
      const read = waitAfter(source, row.script, row.print)
      return read === row.wait && row.wait !== 'long' ? [] : [`${name}: ${read}, not ${row.wait}`]
    })
    expect(drift).toEqual([])
  })

  it.each(LONG)('keeps %s\'s "%s" at B_WAIT_TIME_LONG', (label, print) => {
    expect(waitAfter(readFileSync(SCRIPTS_FILE, 'utf8'), label, print)).toBe('long')
  })
})
