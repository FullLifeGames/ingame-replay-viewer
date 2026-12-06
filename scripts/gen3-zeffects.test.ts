// The Z effects and the G-Max side effects (#171) against the pinned tree: @pkmn's `zMove.effect`
// by move against `moves_info.h`, each effect's line through `SetZEffect` and `gZEffectStringIds`,
// Z-Curse's Attack, and each G-Max side effect's lines through the tables its move's type or
// hazard picks. The files are read in place and nothing of them is written anywhere; each block
// skips without the tree.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { Dex } from '@pkmn/dex'
import { describe, expect, it } from 'vitest'

import { GMAX_TEMPLATES } from '../src/gen3/text/phrases-gmax.ts'
import { TURN_TEMPLATES } from '../src/gen3/text/phrases-turn.ts'
import { Z_TEMPLATES } from '../src/gen3/text/phrases-z.ts'
import { entries } from './gen3-tree-entries.ts'
import { readerTree } from './rom-paths.ts'

const TREE = readerTree()
const MOVES = join(TREE, 'src', 'data', 'moves_info.h')
const Z_MOVE = join(TREE, 'src', 'battle_z_move.c')
const MESSAGES = join(TREE, 'src', 'battle_message.c')
const DYNAMAX = join(TREE, 'src', 'battle_dynamax.c')
const SET_EFFECT = join(TREE, 'src', 'battle_set_effect.c')
const SWITCH_IN = join(TREE, 'src', 'battle_switch_in.c')
const read = (file: string) => readFileSync(file, 'utf8')

/** @pkmn's Z effects other than the raises, with the expansion's Z effect and its line's B_MSG. */
const Z_EFFECTS = [
  ['heal', 'Z_EFFECT_RECOVER_HP', 'B_MSG_Z_RECOVER_HP', Z_TEMPLATES.zRestoreHp],
  ['crit2', 'Z_EFFECT_BOOST_CRITS', 'B_MSG_Z_BOOST_CRITS', Z_TEMPLATES.zBoostCrit],
  ['clearnegativeboost', 'Z_EFFECT_RESET_STATS', 'B_MSG_Z_RESET_STATS', Z_TEMPLATES.zResetStats],
  ['redirect', 'Z_EFFECT_FOLLOW_ME', 'B_MSG_Z_FOLLOW_ME', TURN_TEMPLATES.centerOfAttention],
  ['healreplacement', 'Z_EFFECT_RESTORE_REPLACEMENT_HP', 'B_MSG_Z_HP_TRAP', Z_TEMPLATES.zHpTrap],
] as const

/**
 * The moves of `moves_info.h` whose Z effect is `effect`, by @pkmn's ids; a move @pkmn gives no
 * Z-Move, such as Gen 9's Fillet Away, no log can show.
 */
function movesOfZEffect(source: string, effect: string): Set<string> {
  const pattern = new RegExp(String.raw`\.zMove\s*=\s*\{\s*\.effect\s*=\s*${effect}\s*\}`)
  const names = entries(source, 'MOVE')
    .filter(([, entry]) => pattern.test(entry))
    .map(([, entry]) => /\.name\s*=\s*COMPOUND_STRING\("([^"]*)"\)/.exec(entry)?.[1] ?? '')
  const moves = names.map((name) => Dex.moves.get(name)).filter((move) => move.zMove)
  return new Set(moves.map((move) => move.id))
}

/** The body of `SetZEffect`, whose arms play each Z effect. */
const setZEffect = () => /void SetZEffect\([\s\S]*?\n\}/.exec(read(Z_MOVE))?.[0] ?? ''

/** The text of `case <label>:` up to its `break`. */
function caseOf(source: string, label: string): string {
  const start = source.indexOf(`case ${label}:`)
  return start === -1 ? '' : source.slice(start, source.indexOf('break;', start))
}

/** The rows `[KEY] = STRINGID_…` of the table `name` in `source`. */
function tableOf(source: string, name: string): Map<string, string> {
  const body = new RegExp(String.raw`${name}\[\]\s*=\s*\{([^}]*)\}`).exec(source)?.[1] ?? ''
  const rows = body.matchAll(/\[(\w+)\]\s*=\s*(STRINGID_\w+)/g)
  return new Map([...rows].map(([, key = '', id = '']) => [key, id]))
}

describe.skipIf(!existsSync(MOVES))('the Z effects other than the raises (pinned tree)', () => {
  it.each(Z_EFFECTS)("are @pkmn's %s moves, the moves of %s", (pkmn, effect) => {
    const ours = Dex.moves.all().filter((move) => move.zMove?.effect === pkmn)
    expect(ours.length).toBeGreaterThan(0)
    expect(movesOfZEffect(read(MOVES), effect)).toEqual(new Set(ours.map((move) => move.id)))
  })

  it.each(Z_EFFECTS)('say for %s (%s) the line of %s', (_, effect, message, template) => {
    expect(caseOf(setZEffect(), effect)).toContain(message)
    expect(tableOf(read(MESSAGES), 'gZEffectStringIds').get(message)).toBe(template.id)
  })

  it('raise Attack for a Z-Curse of a Pokémon that is no Ghost', () => {
    const curse = /if \(effect == Z_EFFECT_CURSE\)\s*\{([^}]*)\}/.exec(setZEffect())?.[1] ?? ''
    expect(curse).toMatch(
      /TYPE_GHOST\)\)\s*effect = Z_EFFECT_RECOVER_HP;\s*else\s*effect = Z_EFFECT_ATK_UP_1;/,
    )
    expect(movesOfZEffect(read(MOVES), 'Z_EFFECT_CURSE')).toEqual(new Set(['curse']))
    expect(caseOf(setZEffect(), 'Z_EFFECT_ATK_UP_1')).toContain('STAT_ATK')
  })
})

/** The G-Max Moves whose side effect hurts the Pokémon of other types, with their templates. */
const NON_TYPES = [
  ['G-Max Vine Lash', GMAX_TEMPLATES.vineLash, GMAX_TEMPLATES.vineLashHurt],
  ['G-Max Cannonade', GMAX_TEMPLATES.cannonade, GMAX_TEMPLATES.cannonadeHurt],
  ['G-Max Wildfire', GMAX_TEMPLATES.wildfire, GMAX_TEMPLATES.wildfireHurt],
  ['G-Max Volcalith', GMAX_TEMPLATES.volcalith, GMAX_TEMPLATES.volcalithHurt],
] as const

/** The values of the enum `name` in `source`, in order. */
function enumOf(source: string, name: string): string[] {
  const body = new RegExp(String.raw`enum ${name}\s*\{([^}]*)\}`).exec(source)?.[1] ?? ''
  return [...body.matchAll(/(B_MSG_\w+)/g)].map(([, value = '']) => value)
}

describe.skipIf(!existsSync(DYNAMAX))('the G-Max side effects (pinned tree)', () => {
  const ids = join(TREE, 'include', 'constants', 'battle_string_ids.h')

  it.each(NON_TYPES)("say %s's start and damage by the move's type", (name, start, hurt) => {
    const constant = `MOVE_${name.toUpperCase().replaceAll('-', '_').replaceAll(' ', '_')}`
    const entry = entries(read(MOVES), 'MOVE').find(([key]) => key === constant)?.[1] ?? ''
    const type = /\.type\s*=\s*(TYPE_\w+)/.exec(entry)?.[1] ?? ''
    const chooser = /void ChooseDamageNonTypesString[\s\S]*?\n\}/.exec(read(DYNAMAX))?.[0] ?? ''
    const message = /(B_MSG_\w+)/.exec(caseOf(chooser, type))?.[1] ?? ''
    const at = enumOf(read(ids), 'DamageNonTypesStartStringID').indexOf(message)
    expect(at).toBeGreaterThanOrEqual(0)
    const hurtMessage = enumOf(read(ids), 'DamageNonTypesDmgStringID')[at] ?? ''
    const source = read(MESSAGES)
    expect(tableOf(source, 'gDamageNonTypesStartStringIds').get(message)).toBe(start.id)
    expect(tableOf(source, 'gDamageNonTypesDmgStringIds').get(hurtMessage)).toBe(hurt.id)
  })

  it("says G-Max Steelsurge's start, damage and clearing by the hazard's tables", () => {
    const set = /HandleSetEffectSteelsurge[\s\S]*?\n\}/.exec(read(SET_EFFECT))?.[0] ?? ''
    const hurt = caseOf(read(SWITCH_IN), 'HAZARDS_STEELSURGE')
    const hazards = tableOf(read(MESSAGES), 'gDmgHazardsStringIds')
    expect(hazards.get(/(B_MSG_\w+)/.exec(set)?.[1] ?? '')).toBe(GMAX_TEMPLATES.steelsurge.id)
    expect(hazards.get(/(B_MSG_\w+)/.exec(hurt)?.[1] ?? '')).toBe(GMAX_TEMPLATES.steelsurgeHurt.id)
    expect(tableOf(read(MESSAGES), 'gRemoveHazardsStringIds').get('HAZARDS_STEELSURGE')).toBe(
      GMAX_TEMPLATES.steelsurgeGone.id,
    )
  })
})
