// The pause before an ability pop-up holds against the pinned tree (#134, plan §2): each script
// of the table in pop-up-wait.ts pauses its wait before its first pop-up in battle_scripts_1.s,
// after the script's last visible instruction or label, and the scripts the other pop-ups of the
// test replays run pause there not at all. Each row's abilities are the ones the C of the tree
// sends down its script (SENDERS), so an arm the expansion adds or drops fails by the ability's
// name. The files are read in place and nothing of them is written anywhere; each block skips
// without the tree.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { toID } from '@pkmn/dex'
import { describe, expect, it } from 'vitest'

import type { Wait } from '../src/gen3/stream/instructions.ts'
import abilityTable from '../src/gen3/tables/abilities.json'
import { POP_UP_WAITS } from '../src/gen3/translate/pop-up-wait.ts'
import { readerTree } from './rom-paths.ts'

const SCRIPTS_FILE = join(readerTree(), 'data', 'battle_scripts_1.s')
const C_FILES = ['battle_util.c', 'battle_stat_change.c', 'battle_script_commands.c'] as const
type CFile = (typeof C_FILES)[number]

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

/** The C files of the tree by name, read once. */
type Sources = (file: CFile) => string

/** The text of the C function `name`, from its definition to the brace that closes it. */
function functionOf(source: string, name: string): string {
  const lines = source.split('\n')
  const head = new RegExp(`^\\w[\\w\\s*]*\\b${name}\\(`)
  const start = lines.findIndex((line) => head.test(line) && !line.trimEnd().endsWith(';'))
  if (start === -1) throw new Error(`the tree defines no ${name}`)
  const end = lines.findIndex((line, at) => at > start && line.startsWith('}'))
  return lines.slice(start, end + 1).join('\n')
}

const CASE = /^\s*case (ABILITY_\w+):/
const ARM_END = /^\s*(?:case \w+:|default:)|^}/

/** The abilities of the `case ABILITY_*` arms whose body holds `needle`, falling through. */
function armsHolding(source: string, needle: string): string[] {
  const lines = source.split('\n')
  return lines.flatMap((line, at) => {
    const ability = CASE.exec(line)?.[1]
    if (ability === undefined) return []
    const rest = lines.slice(at + 1)
    const first = rest.findIndex((next) => !CASE.test(next))
    const body = rest.slice(Math.max(0, first))
    const end = body.findIndex((next) => ARM_END.test(next))
    return body.slice(0, end).join('\n').includes(needle) ? [ability] : []
  })
}

/** The abilities that `text` compares with `==`. */
const comparedIn = (text: string) =>
  [...text.matchAll(/==\s*(ABILITY_\w+)/g)].map(([, id = '']) => id)

/** The abilities the nearest `if` above each line that holds `needle` compares. */
function conditionsBefore(source: string, needle: string): string[] {
  const lines = source.split('\n')
  return lines.flatMap((line, at) => {
    if (!line.includes(needle)) return []
    return comparedIn(lines.slice(0, at).findLast((above) => /\bif \(/.test(above)) ?? '')
  })
}

const calledBy = (label: string) => (c: Sources) =>
  armsHolding(c('battle_util.c'), `BattleScriptCall(${label})`)

/**
 * Where the pinned tree sends a Pokémon down each script of the table, as the expansion's
 * constants: the weather abilities' arms but the ones `TryChangeWeatherWithAbility` sends to a
 * script of their own (Orichalcum Pulse), the Surges' and Trace's arms, the stat loss arms of
 * `CanAbilityPreventStatLoss`, the sleep check before `BattleScript_PrintAbilityMadeIneffective`
 * and the abilities `ProteanTryChangeType` lets change their type.
 */
const SENDERS: Readonly<Record<string, (c: Sources) => string[]>> = {
  BattleScript_WeatherAbilityActivates: (c) => {
    const own = comparedIn(functionOf(c('battle_util.c'), 'TryChangeWeatherWithAbility'))
    const arms = armsHolding(c('battle_util.c'), 'TryChangeWeatherWithAbility(')
    return arms.filter((id) => !own.includes(id))
  },
  BattleScript_ElectricSurgeActivates: calledBy('BattleScript_ElectricSurgeActivates'),
  BattleScript_GrassySurgeActivates: calledBy('BattleScript_GrassySurgeActivates'),
  BattleScript_MistySurgeActivates: calledBy('BattleScript_MistySurgeActivates'),
  BattleScript_PsychicSurgeActivates: calledBy('BattleScript_PsychicSurgeActivates'),
  BattleScript_TraceActivates: calledBy('BattleScript_TraceActivates'),
  BattleScript_AbilityNoStatLoss: (c) =>
    armsHolding(functionOf(c('battle_stat_change.c'), 'CanAbilityPreventStatLoss'), 'return TRUE'),
  BattleScript_PrintAbilityMadeIneffective: (c) =>
    conditionsBefore(c('battle_util.c'), '= BattleScript_PrintAbilityMadeIneffective;'),
  BattleScript_ProteanActivates: (c) =>
    comparedIn(functionOf(c('battle_script_commands.c'), 'ProteanTryChangeType')),
}

const ABILITY_IDS: ReadonlyMap<string, string> = new Map(
  Object.entries(abilityTable).map(([constant, [, name]]) => [constant, toID(String(name))]),
)

/** What the row of `label` lacks or holds beyond the abilities the tree sends down its script. */
function rowDrift(label: string, abilities: readonly string[], c: Sources): string[] {
  const read = SENDERS[label]
  if (read === undefined) return [`${label}: the spec reads no senders for it`]
  const sent = read(c).map((constant) => ABILITY_IDS.get(constant) ?? constant)
  const lacks = sent.filter((id) => !abilities.includes(id))
  const beyond = abilities.filter((id) => !sent.includes(id))
  return [
    ...lacks.map((id) => `${label}: the row lacks ${id}, which the tree sends there`),
    ...beyond.map((id) => `${label}: the row holds ${id}, which the tree does not send there`),
  ]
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

const C_PATHS = C_FILES.map((file) => join(readerTree(), 'src', file))

describe.skipIf(!C_PATHS.every((path) => existsSync(path)))(
  "the abilities of the pop-ups' pauses (pinned tree)",
  () => {
    it('are the ones the tree sends down each script that pauses', () => {
      const texts = new Map(
        C_FILES.map((file, at) => [file, readFileSync(C_PATHS[at] ?? '', 'utf8')]),
      )
      const c: Sources = (file) => texts.get(file) ?? ''
      const drift = Object.entries(POP_UP_WAITS).flatMap(([label, { abilities }]) =>
        rowDrift(label, abilities, c),
      )
      expect(drift).toEqual([])
    })
  },
)
