// The HP check of a whole replay's run (#221): at every mark the page reads the HP and the maximum
// HP of the Pokémon behind each party slot of both clients, and at each block's answer the run
// compares them with the backend's. The backend's are the parties as the replay writes them, after
// the HP commands of the blocks up to there: a replay with real HP holds them on the log's scale,
// one with percentages on 100. The writer's battle state cannot serve here, for a block's end need
// not fall between two of its events. Each slot is held to the Pokémon whose mon ID it reads; the
// party check (gen5-moment-party.ts) holds the order. The layouts come from build/gen5/bw2.json.
import type { WrittenSides } from '../src/gen5/backend/party-mon.ts'
import type { Gen5Block } from '../src/gen5/backend/replay.ts'
import { PARK_SIDES } from '../src/gen5/backend/slots.ts'
import { offsetOf, slotAddress } from '../src/gen5/battle-mons.ts'
import type { BattleNumbers } from '../src/gen5/bw2-numbers.ts'
import type { MarkRecord } from '../src/gen5/hook.ts'
import type { RamRef } from '../src/gen5/ram-check.ts'
import type { ServerCommand } from '../src/gen5/server-cmd.ts'
import { type PartyStart, slotName, valuesOf } from './gen5-moment-party.ts'
import type { Side } from './gen5-moment-scene.ts'

const SIDES: readonly Side[] = ['near', 'far']

/** BattleMonCore's fields that the check reads, by the name each value has in a mark. */
const FIELDS = [
  ['hp', 'hp'],
  ['maxHp', 'maxHP'],
] as const

/** Two refs per party slot of each client: the slot's pointer, then a hop to the HP and to the
 * maximum HP of the BattleMonCore it points at, two bytes each. */
export function hpRefs(
  battle: { readonly parties: PartyStart },
  numbers: { readonly battle: BattleNumbers },
): RamRef[] {
  const fields = FIELDS.map(
    ([name, field]) => [name, offsetOf(numbers.battle.monCore, field, 'BattleMonCore')] as const,
  )
  return SIDES.flatMap((side) => {
    const { slots, mons } = battle.parties[side]
    return mons.flatMap((_, slot) =>
      fields.map(([name, offset]) => ({
        name: `${slotName(side, slot)}.${name}`,
        address: slotAddress(slots, slot),
        hops: [offset],
        width: 2 as const,
      })),
    )
  })
}

interface Hp {
  hp: number
  readonly maxHp: number
}

/** Each Pokémon's HP and maximum as the replay writes its party, by the mon ID of its start
 * slot. */
function writtenHps(start: PartyStart, parties: WrittenSides): Map<number, Hp> {
  return new Map(
    SIDES.flatMap((side) =>
      start[side].mons.map(({ monId }, slot): [number, Hp] => {
        const written = parties[PARK_SIDES[side]][slot]
        return [monId, { hp: written?.hp ?? NaN, maxHp: written?.maxHp ?? NaN }]
      }),
    ),
  )
}

/** Takes `held` through the HP commands of a block. */
function follow(held: Map<number, Hp>, commands: readonly ServerCommand[]): void {
  for (const { command, args } of commands) {
    const [monId = -1, amount = 0] = args
    const mon = held.get(monId)
    if (mon === undefined) continue
    if (command === 'SC_OP_SUBTRACT_HP') mon.hp -= amount
    if (command === 'SC_OP_ADD_HP') mon.hp += amount
    if (command === 'SC_OP_ZERO_HP') mon.hp = 0
  }
}

const shown = (hp: number | undefined, maxHp: number | undefined) =>
  hp === undefined ? 'none' : `${String(hp)}/${maxHp === undefined ? 'none' : String(maxHp)}`

/** A line for each slot of the mark `name` whose HP or maximum differs from `held`'s. */
function compared(name: string, values: string, start: PartyStart, held: Map<number, Hp>) {
  const read = valuesOf(values)
  return SIDES.flatMap((side) =>
    start[side].mons.map((_, slot) => {
      const at = slotName(side, slot)
      const has = held.get(read.get(at) ?? -1)
      const [hp, maxHp] = [read.get(`${at}.hp`), read.get(`${at}.maxHp`)]
      if (has && hp === has.hp && maxHp === has.maxHp) return undefined
      const game = shown(hp, maxHp)
      const backend = shown(has?.hp, has?.maxHp)
      const where = `${name}: ${side} slot ${String(slot)}`
      return `${where}: the game reads ${game}; the backend has ${backend}`
    }),
  )
}

/** A line for each slot whose HP or maximum differs at a block's answer and for a block with no
 * mark, which counts as one check, then the count. */
export function hpLines(
  blocks: readonly Gen5Block[],
  marks: readonly Pick<MarkRecord, 'name' | 'values'>[],
  start: PartyStart,
  parties: WrittenSides,
): { lines: string[]; off: number } {
  const held = writtenHps(start, parties)
  const checks = blocks.flatMap((block) => {
    follow(held, block.commands)
    const name = `${block.name}-answered`
    const mark = marks.findLast((one) => one.name === name)
    return mark === undefined ? [`${name}: no mark`] : compared(name, mark.values, start, held)
  })
  const lines = checks.filter((line) => line !== undefined)
  const summary = `HP: ${String(checks.length)} checks, ${String(lines.length)} off`
  return { lines: [...lines, summary], off: lines.length }
}
