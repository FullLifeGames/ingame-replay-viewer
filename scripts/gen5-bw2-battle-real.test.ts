// The battle's constants and rules that the Gen 5 backend names (#106), the double's setup
// (#167), the gauge's places that hide the near box's HP numbers (#137, a double's #167) and the
// stage's that hide a film set's disc (#182), the client's switch to the skip (#223) and the change of the scenery (#273), on
// pokebw2's real numbers: build/gen5/bw2.json, which scripts/gen5-bw2.ts generates from the pinned
// checkout. CI fetches the pin and generates the file before the check, so there a missing file
// fails the guard; on a machine without it the relations skip. CI's log is public, so every
// assertion compares names or booleans: a failure names the role and shows no number of pokebw2.
import { existsSync, readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { battlePos } from '../src/gen5/battle-mons.ts'
import type { Bw2Numbers } from '../src/gen5/bw2-numbers.ts'
import { discSteps } from '../src/gen5/disc.ts'
import { JOIN_MEMBERS } from '../src/gen5/foe-join.ts'
import { SCENERY_MEMBERS } from '../src/gen5/scenery-order.ts'
import { scenerySteps } from '../src/gen5/scenery.ts'
import { entryInside, numbersSteps } from '../src/gen5/hp-numbers.ts'
import { readSources } from './gen5-bw2.ts'
import { CONSTANT_PREFIXES } from './gen5-bw2-battle.ts'
import { SETUPS, setupClients } from './gen5-bw2-clients.ts'
import { gaugeRelations } from './gen5-bw2-gauge.ts'
import { stageRelations } from './gen5-bw2-stage.ts'
import { skipRelations } from './gen5-bw2-skip.ts'
import { monIdRule } from './gen5-bw2-mon-ids.ts'
import { listedReader } from './gen5-bw2-source.ts'
import { structLayout } from './gen5-bw2-struct.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

const FILE = GEN5_PATHS.bw2Json

// Scene: CI must never pass with the spec on real numbers skipped.
it.runIf(Boolean(process.env.CI))('finds build/gen5/bw2.json under CI', () => {
  expect(existsSync(FILE), 'build/gen5/bw2.json exists').toBe(true)
})

let cached: Bw2Numbers | undefined
const real = (): Bw2Numbers => (cached ??= JSON.parse(readFileSync(FILE, 'utf8')) as Bw2Numbers)

/** The weathers, the major conditions with confusion, and the stat stages with HP that the
 * backend's lines write, by pokebw2's names. */
const NEEDED = {
  weathers: ['NONE', 'SUN', 'RAIN', 'HAIL', 'SANDSTORM'].map((name) => `BTL_WEATHER_${name}`),
  conditions: ['NONE', 'PARALYSIS', 'SLEEP', 'FREEZE', 'BURN', 'POISON', 'CONFUSION'].map(
    (name) => `CONDITION_${name}`,
  ),
  stats: [
    ...['ATTACK', 'DEFENSE', 'SP_ATTACK', 'SP_DEFENSE', 'SPEED', 'ACCURACY', 'EVASION'].map(
      (name) => `BATTLEMON_${name}_STAGE`,
    ),
    'BATTLEMON_HP',
    'BATTLEMON_MAX_HP',
  ],
}

/** The members of BattleMon that a join leaves as the placeholder has them: the slot's own pointer
 * and mon ID, the moves, whose members JOIN_MOVE_MEMBERS names, and the state of a Pokémon that
 * never came in, which the battle's start gives every one alike. */
const KEPT = [
  ...['src', 'monId', 'illusionDisguise', 'consumedItem', 'transformed', 'illusion', 'appeared'],
  ...['conditions', 'conditionCounters', 'confrontedMonCount', 'confrontedMons'],
]
  .map((name) => `core.${name}`)
  .concat(
    ['moves', 'statStages', 'critStage', 'usedMoveKindCount', 'prevMoveType', 'turnsOnField'],
    ['appearTurn', 'prevMoveUsed', 'prevMoveId', 'consecutiveMoveCount', 'prevTargetPos'],
    ['turnFlags', 'conditionFlags', 'counters', 'damageRecords', 'damageRecordCounts'],
    ['damageRecordTurn', 'damageRecordSpare', 'substituteHP', 'comboMove', 'comboMonId'],
  )

describe.skipIf(!existsSync(FILE))(
  "the battle's constants and rules on the generated numbers",
  () => {
    // Scene: a turn of the replay names the weather, the condition or the stat stage it shows.
    it('name every weather, condition and stat the backend needs, each group with values of its own', () => {
      const { constants } = real().battle
      const groups = Object.values(NEEDED)
      expect(groups.flat().filter((name) => constants[name] === undefined)).toEqual([])
      const shared = Object.entries(NEEDED).filter(
        ([, names]) => new Set(names.map((name) => constants[name])).size !== names.length,
      )
      expect(shared.map(([group]) => group)).toEqual([])
    })

    it("hold only the four prefixes, so no side's or field's condition", () => {
      const { constants } = real().battle
      const other = (name: string) => !CONSTANT_PREFIXES.some((prefix) => name.startsWith(prefix))
      expect(Object.keys(constants).filter(other)).toEqual([])
    })

    // Scene: a server command names a Pokémon by its mon ID, the client's first plus its slot.
    it("give each client of the battle a first mon ID, and every client's IDs a party, apart", () => {
      const { battle, pkm } = real()
      const { firstByClient, perClient } = battle.monIds
      const sorted = [...firstByClient].sort((a, b) => a - b)
      const apart = sorted.every(
        (first, at) => at === 0 || first >= (sorted[at - 1] ?? 0) + perClient,
      )
      expect(apart, "the clients' ranges apart").toBe(true)
      expect(perClient >= (pkm.constants.PARTY_SIZE ?? Infinity), 'a party in each range').toBe(
        true,
      )
      const each = firstByClient.length >= battle.single.clientCount
      expect(each, "a first mon ID for each of the single battle's clients").toBe(true)
      const atPin = monIdRule(readSources(listedReader(GEN5_PATHS.pokebw2)).mainC)
      expect(JSON.stringify(atPin) === JSON.stringify(battle.monIds), 'the rule at the pin').toBe(
        true,
      )
    })

    // Scene: the replay's battle may end in the player's loss, which must not black out (#110).
    it('give the setup flag one bit, inside the setup flags member', () => {
      const { constants, layouts } = real().entry
      const flag = constants.BTL_SETUP_FLAG_NO_BLACKOUT ?? 0
      const bit = Math.log2(flag)
      expect(Number.isInteger(bit), 'a power of two').toBe(true)
      const flags = layouts.BtlSetup?.fields.flags
      const inside = flags !== undefined && flags.bit === undefined && bit < 8 * flags.size
      expect(inside, 'inside BtlSetup.flags').toBe(true)
    })

    // Scene: the page writes a copied move into the Pokémon in place (#241), at an offset that
    // the unions before it decide. Some of BattleMon's members are named after their place, so the
    // names stay out of the log too.
    it('lay out BattleMon with each member named after a hex place at that place', () => {
      const { pokeparamH } = readSources(listedReader(GEN5_PATHS.pokebw2))
      const { fields } = structLayout(pokeparamH, 'BattleMon')
      const named = Object.entries(fields).flatMap(([name, { offset }]) => {
        const place = /^padding([0-9A-F]{2,3})$/.exec(name)?.[1]
        return place === undefined ? [] : [offset === Number.parseInt(place, 16)]
      })
      expect(named.length > 0, 'members named after a place').toBe(true)
      expect(named.every(Boolean), 'each stands at the place its name gives').toBe(true)
    })

    it('hold whole move slots before the move count', () => {
      const { mon, moveWork } = real().battle
      const { moves, moveCount } = mon.fields
      if (moves === undefined || moveCount === undefined) throw new Error('mon lacks a member')
      expect(moves.size % moveWork.size === 0, 'whole slots').toBe(true)
      expect(moveCount.offset >= moves.offset + moves.size, 'the count after them').toBe(true)
    })

    // Scene: a foe joins a running battle over a placeholder (#269). A member that the join leaves
    // out by mistake would stay the placeholder's, so each one is written or kept for a reason.
    it("write or keep each member of a joining foe's Pokémon", () => {
      const { pokeparamH } = readSources(listedReader(GEN5_PATHS.pokebw2))
      const names = Object.keys(structLayout(pokeparamH, 'BattleMon').fields)
      const known = [...JOIN_MEMBERS, ...KEPT]
      const under = (name: string) =>
        known.some((one) => name === one || name.startsWith(`${one}.`))
      const left = names.filter(
        (name) => name !== 'core' && !name.startsWith('padding') && !under(name),
      )
      expect(left).toEqual([])
      expect(KEPT.filter((name) => !names.includes(name) || JOIN_MEMBERS.includes(name))).toEqual(
        [],
      )
    })

    // Scene: a replay's names are mostly ASCII, and each of those characters must not turn to "?".
    it('give the characters of both battle fonts every letter and digit of ASCII', () => {
      const { chars } = real().font
      const ascii = Array.from({ length: 0x80 }, (_, code) => String.fromCharCode(code)).filter(
        (char) => /[A-Za-z0-9]/.test(char),
      )
      expect(ascii.filter((char) => !chars.includes(char))).toEqual([])
    })

    // Scene: a double's near right Pokémon stands at its client's second position, and a spread
    // move's animation names BTL_POS_NONE as its target.
    it("give each client of the double battle two positions of its own, past them no Pokémon's", () => {
      const { double, posNone } = real().battle
      const clients = Array.from({ length: double.clientCount }, (_, client) => client)
      const positions = clients.flatMap((client) =>
        [0, 1].map((at) => battlePos(double, client, at)),
      )
      expect(new Set(positions).size === clients.length * 2, 'the positions differ').toBe(true)
      const third = clients.filter((client) => {
        try {
          battlePos(double, client, 2)
          return true
        } catch {
          return false
        }
      })
      expect(third.length === 0, 'no client at a third position').toBe(true)
      expect(positions.includes(posNone), "BTL_POS_NONE is no Pokémon's position").toBe(false)
    })

    it("hold the double battle's clients to its setup, the same as the single's", () => {
      const { single, double } = real().battle
      const sources = readSources(listedReader(GEN5_PATHS.pokebw2))
      const atPin = setupClients(sources.mainC, sources.clientH, SETUPS.double)
      const same =
        atPin.player === double.clients.player && atPin.opponent === double.clients.opponent
      expect(same, "each side's client is the one BtlMain_SetupAloneDouble creates for it").toBe(
        true,
      )
      const asSingle =
        double.clients.player === single.clients.player &&
        double.clients.opponent === single.clients.opponent
      expect(asSingle, "the double's clients are the single's").toBe(true)
    })

    // Scene: a double's near boxes are the gauge entries of both near view positions.
    it("name both near view positions of a double, apart and each inside the gauge's entries", () => {
      const { gauge } = real()
      const near = [gauge.constants.BTLV_MCSS_POS_PLAYER_1, gauge.constants.BTLV_MCSS_POS_PLAYER_2]
      expect(near[0] !== near[1], 'the two near view positions differ').toBe(true)
      const inside = near.every((position) => entryInside(gauge.layouts, position))
      expect(inside, 'both inside BtlvGauge.entries').toBe(true)
    })

    // Scene: the hide of the near box's HP numbers (#137) follows sBtlvEffect to one actor of the
    // gauge, so each layout on the way must agree with the source's own comments.
    it("hold the gauge's chain, layouts and flags to their relations", () => {
      const sources = readSources(listedReader(GEN5_PATHS.pokebw2))
      expect(gaugeRelations(real().gauge, sources)).toEqual([])
    })

    // Scene: the plan writes the hide through these numbers, for one near box or two (#167), so it
    // must build on them; the error stays out of the log, as it may name a place.
    it('build the hide of the near HP numbers on the real numbers', () => {
      const builds = () => {
        try {
          const styles = ['single', 'double'] as const
          return styles.every(
            (style) => numbersSteps(real().gauge, style, undefined).steps.length === 2,
          )
        } catch {
          return false
        }
      }
      expect(builds(), 'until gauges and write hide-numbers build for a single and a double').toBe(
        true,
      )
    })

    // Scene: the hide of a film set's disc (#182) follows sBtlvEffect to each ground's scale, so
    // each layout on the way must agree with the source's own comments, and the steps must build.
    it("hold the stage's chain and layouts to their relations, and build the disc's hide", () => {
      const sources = readSources(listedReader(GEN5_PATHS.pokebw2))
      expect(stageRelations(real().stage, sources)).toEqual([])
      const film = { background: 'studio_11_1', style: 'single' } as const
      const builds = () => {
        try {
          return discSteps(real().stage, film, undefined).steps.length === 2
        } catch {
          return false
        }
      }
      expect(builds(), 'until stage and write hide-disc build').toBe(true)
    })

    // Scene: a jump to a turn writes a procedure into the client and clears one bit of the effect
    // work (#223), so both places must agree with what the source says beside them.
    it("hold the skip's layouts and procedures to their relations", () => {
      const sources = readSources(listedReader(GEN5_PATHS.pokebw2))
      expect(skipRelations(real().skip, sources)).toEqual([])
    })

    // Scene: the change of the scenery puts a routine, its order block and room for the light's
    // colours at the end of the adapter's buffer. ROUTINE_SIZE is ours, above what we compile.
    it('build the change of the scenery on every background, with room for the routine', () => {
      const ROUTINE_SIZE = 900
      const bytes = Array.from({ length: ROUTINE_SIZE }, () => 0)
      const order = [...SCENERY_MEMBERS]
      const build = { bytes, size: ROUTINE_SIZE, run: 0, order, sha256: '' }
      const place = { adapter: 0x2200000, client: 0x2300000, disc: 'hidden' as const }
      const refused = Object.keys(real().entry.backgrounds).filter((background) => {
        try {
          return (['single', 'double'] as const).some(
            (style) =>
              scenerySteps(real(), build, { ...place, style, background })[0]?.kind !== 'write',
          )
        } catch {
          return true
        }
      })
      expect(refused).toEqual([])
    })
  },
)
