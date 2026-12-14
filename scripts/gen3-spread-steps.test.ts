// The steps in which a spread move tells the targets it does not hit (#203), read from the pinned
// tree in place and compared by @pkmn's names. The block skips without the tree.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { Dex } from '@pkmn/dex'
import { describe, expect, it } from 'vitest'

import { NO_EFFECT_ABILITIES, TARGET_FAILURE_CASES } from '../src/gen3/translate/spread-unhit.ts'
import { readerTree } from './rom-paths.ts'

const TREE = readerTree()
const RESOLUTION_FILE = join(TREE, 'src', 'battle_move_resolution.c')
const UTIL_FILE = join(TREE, 'src', 'battle_util.c')

/** The abilities the pin's own, which no log names and @pkmn's dex lacks. */
const PIN_ONLY = new Set(['eelevate'])

describe.skipIf(!existsSync(RESOLUTION_FILE))(
  'the steps of a spread move that hits not all',
  () => {
    it('follow the cases of CancelerTargetFailure in the order of our steps', () => {
      const source = readFileSync(RESOLUTION_FILE, 'utf8')
      const first = source.indexOf('case TARGET_FAILURE_SEMI_INVULNERABILITY:')
      const cases = [...source.slice(first).matchAll(/case TARGET_FAILURE_(\w+):/g)].map(
        (match) => match[1],
      )

      expect(cases.filter((name) => TARGET_FAILURE_CASES.some((own) => own === name))).toEqual([
        ...TARGET_FAILURE_CASES,
      ])
    })

    it('tell the misses after the target failures', () => {
      const source = readFileSync(RESOLUTION_FILE, 'utf8')

      expect(source.indexOf('CancelerAccuracyCheck(struct')).toBeGreaterThan(
        source.indexOf('case TARGET_FAILURE_EFFECTIVENESS:'),
      )
    })

    it('walk each step over the targets by slot, the ally first', () => {
      const source = readFileSync(RESOLUTION_FILE, 'utf8')
      const start = source.indexOf('case TARGET_FAILURE_SEMI_INVULNERABILITY:')
      const body = source.slice(start, source.indexOf('CancelerAccuracyCheck(struct'))

      expect(body.match(/GetTargetBySlot\(cv->battlerAtk, battler\)/g)?.length).toBe(
        TARGET_FAILURE_CASES.length + 2,
      )
      const util = readFileSync(UTIL_FILE, 'utf8')
      const slots = util.slice(util.indexOf('GetTargetFromSlotId(enum'))

      expect(
        [...slots.matchAll(/case B_BATTLER_([123]):\s*return (\w+)\(/g)].map((m) => [m[1], m[2]]),
      ).toEqual([
        ['1', 'GetPartnerBattler'],
        ['2', 'GetBattlerLeftFoe'],
        ['3', 'GetBattlerRightFoe'],
      ])
    })

    it('tell the abilities of the step no effect as the effectiveness step does', () => {
      const source = readFileSync(UTIL_FILE, 'utf8')
      const start = source.indexOf('CalcTypeEffectivenessMultiplierInternal(struct')
      const body = source.slice(start, source.indexOf('MoveIgnoresType(struct', start))
      const ids = new Set(
        [...body.matchAll(/ABILITY_(\w+)/g)].map((match) =>
          (match[1] ?? '').replaceAll('_', '').toLowerCase(),
        ),
      )

      for (const id of ids) {
        if (!PIN_ONLY.has(id)) expect(Dex.abilities.get(id).id, id).toBe(id)
      }
      expect([...ids].filter((id) => !PIN_ONLY.has(id)).toSorted()).toEqual(
        [...NO_EFFECT_ABILITIES].toSorted(),
      )
    })
  },
)
