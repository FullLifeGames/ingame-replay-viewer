// The pause before an ability pop-up holds against the pinned tree (#134, plan §2, #172): each
// script of the table in pop-up-wait.ts pauses its wait before its first pop-up in
// battle_scripts_1.s, after the script's last visible instruction or label, and the scripts the
// other pop-ups of the test replays run pause there not at all. Every script #172 names has a row.
// Each row's abilities are the ones the C of the tree sends down its script (SENDERS in
// gen3-pop-up-senders.ts), so an arm the expansion adds or drops fails by the ability's name. The
// files are read in place and nothing of them is written anywhere; each block skips without the
// tree.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { toID } from '@pkmn/dex'
import { describe, expect, it } from 'vitest'

import type { Wait } from '../src/gen3/stream/instructions.ts'
import abilityTable from '../src/gen3/tables/abilities.json'
import { BEHIND_POP_UP } from '../src/gen3/translate/line-pause.ts'
import { POP_UP_WAITS } from '../src/gen3/translate/pop-up-wait.ts'
import { commandsToPopUp } from './gen3-pop-up-lead.ts'
import { armsHolding, SENDER_FILES, SENDERS, type Sources } from './gen3-pop-up-senders.ts'
import { readerTree } from './rom-paths.ts'

const SCRIPTS_FILE = join(readerTree(), 'data', 'battle_scripts_1.s')

/**
 * The scripts #172 names, by the pop-ups of its rests: Hadron Engine, Orichalcum Pulse and Seed
 * Sower with their scripts for a terrain or a sun already up, Flash Fire, Water Absorb's heal and
 * its block at full HP, Sturdy's endure and its block of a one-hit KO, Magic Bounce, Hyper
 * Cutter's script, the two form change scripts of `pause 5` and Emergency Exit's. Anticipation's
 * `pause 5` script runs nowhere in the tree (see below).
 */
const NAMED = [
  'BattleScript_HadronEngineActivates',
  'BattleScript_HadronEngineActivatesInTerrain',
  'BattleScript_OrichalcumPulseActivates',
  'BattleScript_OrichalcumPulseActivatesInSun',
  'BattleScript_SeedSowerActivates',
  'BattleScript_FlashFireBoost',
  'BattleScript_MoveHPDrain',
  'BattleScript_AbilityProtectedTarget',
  'BattleScript_SturdiedMsg',
  'BattleScript_SturdyPreventsOHKO',
  'BattleScript_MagicBounce',
  'BattleScript_AbilityNoSpecificStatLoss',
  'BattleScript_BattlerFormChange',
  'BattleScript_BattlerFormChangeWithString',
  'BattleScript_EmergencyExit',
]

/**
 * The scripts that the test replays' other pop-ups run (plan §0): Intimidate, Poison Heal,
 * the switch-in lines (Pressure, Mold Breaker, Teravolt, Neutralizing Gas, and Anticipation's
 * shudder), the Ruin abilities, Iron Barbs and Rough Skin, the stat raises (Beast Boost,
 * Dauntless Shield, Speed Boost) and Cursed Body; and Zen Mode's, which flushes the text box
 * before its pop-up where the other form changes pause. Then the two of a status that an ability
 * gives (#224).
 */
const AT_ONCE = [
  'BattleScript_IntimidateActivates',
  'BattleScript_PoisonHealActivates',
  'BattleScript_SwitchInAbilityMsg',
  'BattleScript_RuinAbilityActivates',
  'BattleScript_RoughSkinActivates',
  'BattleScript_AbilityStatChange',
  'BattleScript_CursedBodyActivates',
  'BattleScript_ZenMode',
  'BattleScript_AbilityStatusEffect',
  'BattleScript_SynchronizeActivates',
]

/** The branch each script with branches takes to its pop-up: Overcoat's, past Grass's. */
const TAKEN: Readonly<Record<string, RegExp>> = {
  BattleScript_PowderMoveNoEffect: /ABILITY_OVERCOAT/,
}

/**
 * Each wait as the battle scripts write it: `pause 5` has no B_WAIT_TIME_* of its own, and none
 * (#146) would be `pause 0`, which no script writes.
 */
const PAUSE_TEXT: Readonly<Record<Wait, string>> = {
  shortest: 'pause B_WAIT_TIME_SHORTEST',
  short: 'pause B_WAIT_TIME_SHORT',
  med: 'pause B_WAIT_TIME_MED',
  long: 'pause B_WAIT_TIME_LONG',
  five: 'pause 5',
  none: 'pause 0',
}

/** The wait of a script's `pause` line, if the stream has a name for it. */
const waitOf = (line: string) =>
  (Object.keys(PAUSE_TEXT) as Wait[]).find((wait) => PAUSE_TEXT[wait] === line)

const POP_UP = /^(?:call BattleScript_AbilityPopUp\w*|showabilitypopup)$/
const LABEL = /^\w+::?$/

/** An instruction that shows something or leaves the script: a pause before it holds no pop-up. */
const SHOWS = /^(?:print\w*|playanimation\w*|\w*animation|flushtextbox|call|goto|return|end\d?)\b/

/** The script's lines from `label` on, trimmed, without blank lines and comments. */
function scriptFrom(source: string, label: string): string[] | undefined {
  const lines = source.split('\n').map((line) => line.replace(/@.*$/, '').trim())
  const start = lines.indexOf(`${label}::`)
  return start === -1 ? undefined : lines.slice(start + 1).filter((line) => line !== '')
}

/** The script's lines from `label` on, with the branch of `TAKEN` taken. */
function linesAlong(source: string, label: string): string[] | undefined {
  const lines = scriptFrom(source, label)
  const taken = TAKEN[label]
  if (lines === undefined || taken === undefined) return lines
  const at = lines.findIndex((line) => taken.test(line))
  const target = `${lines[at]?.split(' ').at(-1) ?? ''}:`
  return [...lines.slice(0, at + 1), ...lines.slice(lines.indexOf(target) + 1)]
}

/**
 * The instructions between the first pop-up of `label` and the script's previous visible
 * instruction or label, none where the pop-up comes first, or what keeps the script from having
 * one. A pause anywhere in them holds the pop-up back.
 */
function beforePopUp(source: string, label: string): { before: string[] } | { broken: string } {
  const lines = linesAlong(source, label)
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
  const expected = PAUSE_TEXT[wait]
  if (pauses.length === 1 && waitOf(pauses[0] ?? '') === wait) return undefined
  return pauses.length === 0
    ? `no pause stands before its pop-up, not "${expected}"`
    : `"${pauses.join('; ')}" stands before its pop-up, not "${expected}"`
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

    // The game runs one battle script command a frame (RunBattleScriptCommands), so its pop-up
    // opens the pause's frames and then one frame per command in between after the pause starts.
    // The stream's opens the wait and one frame after PAUSE starts, and the lead makes up the rest.
    it('leads each pop-up by the commands between its pause and its pop-up, less one', () => {
      const source = readFileSync(SCRIPTS_FILE, 'utf8')
      const drift = Object.entries(POP_UP_WAITS).flatMap(([label, { lead }]) => {
        const commands = commandsToPopUp(source, label, TAKEN[label])
        if (typeof commands === 'string') return [`${label}: ${commands}`]
        return commands - 1 === lead
          ? []
          : [`${label}: ${String(commands)} commands to its pop-up, lead ${String(lead)}`]
      })
      expect(drift).toEqual([])
    })

    it('reads `pause 5` as five and every B_WAIT_TIME_* by its name', () => {
      expect(waitOf('pause 5')).toBe('five')
      expect(waitOf('pause B_WAIT_TIME_SHORTEST')).toBe('shortest')
      expect(waitOf('pause 6')).toBeUndefined()
    })

    it('has a row for every script #172 names', () => {
      expect(NAMED.filter((label) => !(label in POP_UP_WAITS))).toEqual([])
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

/** What the script at `label` runs, each `goto` followed, up to its `return`. */
function runOf(source: string, label: string): string[] {
  const lines = scriptFrom(source, label) ?? []
  const end = lines.findIndex((line) => line === 'return' || line.startsWith('goto '))
  const run = lines.slice(0, end).filter((line) => !LABEL.test(line))
  const next = lines[end]?.split(' ')[1]
  return next === undefined ? run : [...run, ...runOf(source, next)]
}

/** The commands of `run` that a status plays or wakes something with, in their order. */
const statusSteps = (run: readonly string[]) =>
  run.flatMap((line) => {
    const [command = ''] = line.split(' ')
    if (command === 'statusanimation') return ['animation']
    if (command.startsWith('print')) return ['line']
    if (command === 'updatestatusicon') return ['icon']
    return command === 'trysynchronize' ? ['synchronize'] : []
  })

describe.skipIf(!existsSync(SCRIPTS_FILE))(
  'the order of a status that an ability gives (pinned tree)',
  () => {
    it.each(['BattleScript_AbilityStatusEffect', 'BattleScript_SynchronizeActivates'])(
      'opens the pop-up of %s before it sets the status',
      (label) => {
        const run = runOf(readFileSync(SCRIPTS_FILE, 'utf8'), label)
        const steps = run.filter((line) => POP_UP.test(line) || line.startsWith('setnonvolatile'))
        expect(steps).toEqual([
          'call BattleScript_AbilityPopUp',
          'setnonvolatilestatus TRIGGER_ON_ABILITY',
        ])
      },
    )

    it.each(['Burn', 'Poison', 'Paralysis', 'Toxic', 'Sleep'])(
      'plays the animation, the line and the icon of %s, then wakes Synchronize',
      (status) => {
        const source = readFileSync(SCRIPTS_FILE, 'utf8')
        const run = runOf(source, `BattleScript_MoveEffect${status}`)
        expect(statusSteps(run)).toEqual(['animation', 'line', 'icon', 'synchronize'])
      },
    )
  },
)

const C_PATHS = SENDER_FILES.map((file) => join(readerTree(), 'src', file))

/** The tree's files the readers take, read once. */
function readSources(): Sources {
  const texts = new Map(
    SENDER_FILES.map((file, at) => [file, readFileSync(C_PATHS[at] ?? '', 'utf8')]),
  )
  return (file) => texts.get(file) ?? ''
}

describe.skipIf(!C_PATHS.every((path) => existsSync(path)))(
  "the abilities of the pop-ups' pauses (pinned tree)",
  () => {
    it('are the ones the tree sends down each script that pauses', () => {
      const c = readSources()
      const drift = Object.entries(POP_UP_WAITS).flatMap(([label, { abilities }]) =>
        rowDrift(label, abilities, c),
      )
      expect(drift).toEqual([])
    })

    it('send the abilities of a pause behind the pop-up down BattleScript_ImmunityProtected', () => {
      const { script: label, abilities } = BEHIND_POP_UP
      expect(rowDrift(label, abilities, readSources())).toEqual([])
    })

    it('send Anticipation down BattleScript_SwitchInAbilityMsg, and no C file to its pause 5 script', () => {
      const c = readSources()
      const shudder = armsHolding(
        c('battle_util.c'),
        'BattleScriptCall(BattleScript_SwitchInAbilityMsg)',
      )
      expect(shudder).toContain('ABILITY_ANTICIPATION')
      const folder = join(readerTree(), 'src')
      const naming = readdirSync(folder)
        .filter((file) => file.endsWith('.c'))
        .filter((file) =>
          readFileSync(join(folder, file), 'utf8').includes('BattleScript_AnticipationActivates'),
        )
      expect(naming).toEqual([])
    })
  },
)
