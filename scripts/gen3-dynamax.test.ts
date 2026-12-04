// A Dynamax's lines and a Max Move's weather hold against the pinned tree (#135, plan D3, D4, D6).
// `BattleScript_DynamaxBegins` empties the text box and says the two lines of `phrases-dynamax.ts`
// before the switch-in. Its "grew huge" lines sit behind the B_SHOW_DYNAMAX_MESSAGE gate, whose
// jump lands on a label past them, and `include/config/battle.h` sets the gate FALSE.
// `BattleScript_DynamaxEnds` and `BattleScript_DynamaxEnds_Ret` empty the text box and say nothing
// before their `return`. `undodynamax` ends a Dynamax at two sites, whose order the translate
// follows (#136, D4): `BattleScript_ActionSwitch` says "come back!" and jumps to
// `BattleScript_DoSwitchOut`, which ends it before `returnatktoball`, and
// `BattleScript_FaintBattler` ends it before `playfaintcry`. `BattleScript_DynamaxEnds_Ret`, the
// script `undodynamax` runs, pauses B_WAIT_TIME_SHORT after the form change.
// `BattleScript_MoveEffectSetWeather` plays B_ANIM_MAX_SET_WEATHER before the weather's line, and
// that animation's script, `gBattleAnimGeneral_SetWeather`, jumps only to scripts that a
// `B_ANIM_*_CONTINUES` entry of `src/battle_anim.c` names and the stream plays, so the weather's
// own animation stands in for it (`max-moves.ts`). The spec reads the files in place and writes
// nothing of them anywhere; each block skips without the tree.
import { existsSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { ANIM } from '../src/gen3/stream/format.ts'
import { DYNAMAX_TEMPLATES } from '../src/gen3/text/phrases-dynamax.ts'
import { readerTree } from './rom-paths.ts'

const SCRIPTS_FILE = join(readerTree(), 'data', 'battle_scripts_1.s')
const CONFIG_FILE = join(readerTree(), 'include', 'config', 'battle.h')
const ANIM_TABLE_FILE = join(readerTree(), 'src', 'battle_anim.c')
const ANIM_SCRIPTS_FILE = join(readerTree(), 'data', 'battle_anim_scripts.s')

const BEGINS = 'BattleScript_DynamaxBegins'
const ENDS_RET = 'BattleScript_DynamaxEnds_Ret'
const ENDS = ['BattleScript_DynamaxEnds', ENDS_RET]
const MESSAGE_GATE = /^jumpifbyteequal B_SHOW_DYNAMAX_MESSAGE, FALSE, \w+$/
const PRINT = /^(?:printstring|printfromtable|printselectionstring)\b/
const ACTION_SWITCH = 'BattleScript_ActionSwitch'
const DO_SWITCH_OUT = 'BattleScript_DoSwitchOut'
const FAINT_BATTLER = 'BattleScript_FaintBattler'
const SET_WEATHER = 'BattleScript_MoveEffectSetWeather'
const MAX_WEATHER_ANIM = 'B_ANIM_MAX_SET_WEATHER'
const GENERAL_SET_WEATHER = 'gBattleAnimGeneral_SetWeather'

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

/**
 * What breaks the gate at `gate`: its jump lands on a label past every line the script says after
 * it.
 */
function gateBroken(lines: readonly string[], gate: number): string[] {
  const target = /\w+$/.exec(lines[gate] ?? '')?.[0] ?? ''
  const at = lines.indexOf(`${target}:`)
  if (at === -1) return [`its message gate jumps to ${target}, which the script does not define`]
  const passed = printsOf(lines.slice(gate + 1, Math.max(gate + 1, at)))
  const after = printsOf(lines.slice(Math.max(gate + 1, at)))
  return [
    ...(passed.length === 0 ? [`its message gate jumps to ${target} past no line`] : []),
    ...(after.length === 0
      ? []
      : [`its message gate jumps to ${target}, ahead of ${after.join(', ')}`]),
  ]
}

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
  return [...broken, ...gateBroken(lines, gate)]
}

/** What breaks an end's rule: it empties the text box and says nothing before its `return`. */
function endBroken(lines: readonly string[]): string[] {
  const back = lines.indexOf('return')
  if (back === -1) return ['holds no return']
  const broken = lines[0] === 'flushtextbox' ? [] : [`starts with "${lines[0] ?? ''}"`]
  const said = printsOf(lines.slice(0, back))
  return said.length === 0 ? broken : [...broken, `says ${said.join(', ')}`]
}

/** The index of the first line that is `step` or starts with it and its operands. */
const stepAt = (lines: readonly string[], step: string) =>
  lines.findIndex((line) => line === step || line.startsWith(`${step} `))

/** What breaks the order of two steps: the script holds both, `first` ahead of `then`. */
function orderBroken(lines: readonly string[], first: string, then: string): string[] {
  const missing = [first, then].filter((step) => stepAt(lines, step) === -1)
  if (missing.length > 0) return missing.map((step) => `holds no ${step}`)
  const [at, next] = [stepAt(lines, first), stepAt(lines, then)]
  return at < next ? [] : [`holds ${lines[next] ?? ''} ahead of ${lines[at] ?? ''}`]
}

/** What breaks the switch's start: it says "come back!" before it jumps to the switch-out. */
const actionSwitchBroken = (lines: readonly string[]) =>
  orderBroken(lines, 'printstring STRINGID_RETURNMON', `jumpifnopursuitswitchdmg ${DO_SWITCH_OUT}`)

/** What breaks the switch-out: it ends the Dynamax before the mon goes back into its ball. */
const doSwitchOutBroken = (lines: readonly string[]) =>
  orderBroken(lines, 'undodynamax BS_ATTACKER', 'returnatktoball')

/** What breaks the faint: it ends the Dynamax before the faint cry. */
const faintBattlerBroken = (lines: readonly string[]) =>
  orderBroken(lines, 'undodynamax BS_FAINTED', 'playfaintcry')

/** What breaks the end that `undodynamax` runs: it pauses short after the form change. */
const endsRetBroken = (lines: readonly string[]) =>
  orderBroken(lines, 'playanimation BS_SCRIPTING, B_ANIM_FORM_CHANGE', 'pause B_WAIT_TIME_SHORT')

/** What breaks the Max Move weather's rule: B_ANIM_MAX_SET_WEATHER plays before its line. */
function setWeatherBroken(lines: readonly string[]): string[] {
  const anim = lines.findIndex((line) => line.endsWith(`, ${MAX_WEATHER_ANIM}`))
  const print = lines.findIndex((line) => PRINT.test(line))
  if (anim === -1 || !lines[anim]?.startsWith('playanimation ')) {
    return [`plays no ${MAX_WEATHER_ANIM}`]
  }
  if (print === -1) return ['says no line']
  return print < anim ? [`says ${lines[print] ?? ''} before ${MAX_WEATHER_ANIM}`] : []
}

/** The `src/battle_anim.c` entries of the general animations: script label to its B_ANIM_* ids. */
function generalAnimsOf(table: string): Map<string, string[]> {
  const byScript = new Map<string, string[]>()
  for (const [, id = '', script = ''] of table.matchAll(/^\s*\[(B_ANIM_\w+)\]\s*=\s*(\w+),/gm)) {
    byScript.set(script, [...(byScript.get(script) ?? []), id])
  }
  return byScript
}

/** The stream's animation of a B_ANIM_*_CONTINUES id: B_ANIM_SANDSTORM_CONTINUES is ours too. */
const streamAnimOf = (id: string) =>
  id
    .slice('B_ANIM_'.length)
    .toLowerCase()
    .replace(/_(\w)/g, (_, letter: string) => letter.toUpperCase())

/** What breaks the jumps of `gBattleAnimGeneral_SetWeather`, by the script each one reaches. */
function jumpsBroken(lines: readonly string[], table: string): string[] {
  const anims = generalAnimsOf(table)
  const own = anims.get(GENERAL_SET_WEATHER) ?? []
  if (!own.includes(MAX_WEATHER_ANIM)) return [`is not the script of ${MAX_WEATHER_ANIM}`]
  const targets = lines.flatMap((line) => /\b(gBattleAnim\w+)$/.exec(line)?.[1] ?? [])
  if (targets.length === 0) return ['jumps to no weather script']
  return targets.flatMap((target) => {
    const ids = (anims.get(target) ?? []).filter((id) => id.endsWith('_CONTINUES'))
    if (ids.length === 0) return [`jumps to ${target}, which no B_ANIM_*_CONTINUES names`]
    if (ids.some((id) => streamAnimOf(id) in ANIM)) return []
    return [`jumps to ${target}, which ${ids.join(', ')} names and the stream lacks`]
  })
}

/** Each broken rule of `label` in the file `file`, named by it. */
function brokenOf(
  file: string,
  label: string,
  rule: (lines: readonly string[]) => string[],
): string[] {
  const lines = scriptOf(readFileSync(file, 'utf8'), label)
  if (lines === undefined) return [`${label}: ${basename(file)} does not define it`]
  return rule(lines).map((broken) => `${label}: ${broken}`)
}

describe.skipIf(!existsSync(SCRIPTS_FILE) || !existsSync(CONFIG_FILE))(
  "a Dynamax's lines (pinned tree)",
  () => {
    it('come before the switch-in, with the "grew huge" line behind its gate', () => {
      expect(brokenOf(SCRIPTS_FILE, BEGINS, beginsBroken)).toEqual([])
    })

    it('stay off in the pinned config', () => {
      const config = readFileSync(CONFIG_FILE, 'utf8')
      const value = /^#define B_SHOW_DYNAMAX_MESSAGE\s+(\w+)/m.exec(config)?.[1]
      expect(value, 'B_SHOW_DYNAMAX_MESSAGE in include/config/battle.h').toBe('FALSE')
    })

    it('hold none at the end', () => {
      expect(ENDS.flatMap((label) => brokenOf(SCRIPTS_FILE, label, endBroken))).toEqual([])
    })

    it('end before the return to the ball and before the faint cry, with a short pause', () => {
      expect([
        ...brokenOf(SCRIPTS_FILE, ACTION_SWITCH, actionSwitchBroken),
        ...brokenOf(SCRIPTS_FILE, DO_SWITCH_OUT, doSwitchOutBroken),
        ...brokenOf(SCRIPTS_FILE, FAINT_BATTLER, faintBattlerBroken),
        ...brokenOf(SCRIPTS_FILE, ENDS_RET, endsRetBroken),
      ]).toEqual([])
    })
  },
)

describe.skipIf(
  ![SCRIPTS_FILE, ANIM_TABLE_FILE, ANIM_SCRIPTS_FILE].every((file) => existsSync(file)),
)("a Max Move's weather (pinned tree)", () => {
  it(`plays ${MAX_WEATHER_ANIM} before its line`, () => {
    expect(brokenOf(SCRIPTS_FILE, SET_WEATHER, setWeatherBroken)).toEqual([])
  })

  it("reaches only weather scripts the stream plays as each weather's own", () => {
    const table = readFileSync(ANIM_TABLE_FILE, 'utf8')
    const rule = (lines: readonly string[]) => jumpsBroken(lines, table)
    expect(brokenOf(ANIM_SCRIPTS_FILE, GENERAL_SET_WEATHER, rule)).toEqual([])
  })
})
