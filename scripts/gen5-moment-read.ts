// The moment script's readings of the battle at its action menu (#72, #78, #97): from main RAM
// once, the player's adapter, the one server waiting for the actions, both front Pokémon and each
// side's whole party as the battle copied it, each Pokémon by its species, item and ability name,
// or "no item" and "no ability" for the format's none.
// It checks that each front Pokémon holds its client's slot 0 by mon ID. With the direct entry's
// team the log says whether each party reads as the park wrote it, and names what differs. The layouts and symbols come from
// build/gen5/bw2.json; scripts/gen5-moment.ts reads main RAM through the page and logs the rest.
import {
  type BattleMonReading,
  findServers,
  frontMon,
  type PartyMonReading,
  partyMons,
  partySlotsAt,
} from '../src/gen5/battle-mons.ts'
import { nameOfNumber } from '../src/gen5/backend/names.ts'
import type { WrittenSides } from '../src/gen5/backend/party-mon.ts'
import { clientOf, monIdOf } from '../src/gen5/backend/slots.ts'
import type { Bw2Numbers, MonIds } from '../src/gen5/bw2-numbers.ts'
import { MAIN_RAM_START } from '../src/gen5/main-ram.ts'
import type { WrittenPkm } from '../src/gen5/pkm-fields.ts'
import { log } from './gen5-page.ts'

type Side = 'near' | 'far'

/** A side's party as the battle copied it: its client, the DS address of its first slot, and
 * its Pokémon in party order at the action menu. */
export interface PartyReading {
  client: number
  slots: number
  mons: readonly PartyMonReading[]
}

export interface Battle {
  adapter: number
  server: number
  near: BattleMonReading
  far: BattleMonReading
  parties: Record<Side, PartyReading>
}

const hex = (value: number) => `0x${value.toString(16)}`

/** The values a party's reading and its written Pokémon share. */
const COMPARED = ['species', 'level', 'hp', 'maxHp', 'item', 'ability'] as const

function symbol(numbers: Bw2Numbers, name: string): number {
  const found = numbers.symbols[name]
  if (!found) throw new Error(`bw2.json names no ${name}`)
  return found.address
}

/** What differs at `slot` between the reading and the Pokémon written, or nothing. */
function slotDiffers(
  read: PartyMonReading | undefined,
  written: WrittenPkm | undefined,
  slot: number,
) {
  const at = `pkms[${String(slot)}]`
  if (read === undefined) return `${at} is not in the battle`
  if (written === undefined) return `${at} was not written`
  const differs = COMPARED.filter((key) => read[key] !== written[key])
  return differs.length > 0 ? `${at} differs in ${differs.join(', ')}` : undefined
}

/** The readings' line of a side's party: how many of the Pokémon written it holds as written,
 * then each slot that differs. With nothing written (the walk) it counts the party read. */
export function partyLine(
  side: Side,
  read: readonly PartyMonReading[],
  written: readonly WrittenPkm[] | undefined,
): string {
  const head = `${side} party:`
  if (written === undefined) return `${head} ${String(read.length)} read`
  const slots = Array.from({ length: Math.max(read.length, written.length) }, (_, i) =>
    slotDiffers(read[i], written[i], i),
  )
  const same = slots.filter((slot, i) => slot === undefined && i < written.length).length
  const differs = slots.filter((slot) => slot !== undefined)
  return [`${head} ${String(same)} of ${String(written.length)} as written`, ...differs].join('; ')
}

/** The line of a front Pokémon's mon ID against the one `monIdOf` gives its client's slot 0. */
export function frontIdLine(side: Side, monId: number, monIds: MonIds, client: number): string {
  const lead = monIdOf(monIds, client, 0)
  const head = `${side} front: mon ID ${String(monId)}`
  return monId === lead
    ? `${head}, as monIdOf gives slot 0`
    : `${head}, but monIdOf gives ${String(lead)} for slot 0`
}

const speciesName = (num: number) => nameOfNumber('species', num) ?? '?'

/** The format's ITEM_NONE and ABILITY_NONE, where it holds them. */
interface Nones {
  readonly item: number | undefined
  readonly ability: number | undefined
}

/** The log's line of one Pokémon of a party: species, level, HP, item and ability by name, and
 * "no item" and "no ability" for the format's none (#139: a Gen 1 or 2 Pokémon has none). */
export function partyMonLine(
  side: Side,
  i: number,
  mon: Omit<PartyMonReading, 'address' | 'monId'>,
  none: Nones,
): string {
  const { level, hp, maxHp } = mon
  const item = mon.item === none.item ? 'no item' : (nameOfNumber('item', mon.item) ?? '?')
  const ability =
    mon.ability === none.ability ? 'no ability' : (nameOfNumber('ability', mon.ability) ?? '?')
  return `${side} party pkms[${String(i)}]: ${speciesName(mon.species)} L${String(level)}, HP ${String(hp)}/${String(maxHp)}, ${item}, ${ability}`
}

/** From main RAM (`ram` from MAIN_RAM_START): the adapter, the one server, both front Pokémon
 * and both parties, the parties logged against `written`, the direct entry's team. */
export function readBattle(
  ram: Uint8Array,
  numbers: Bw2Numbers,
  written: WrittenSides | undefined,
): Battle {
  const view = new DataView(ram.buffer, ram.byteOffset, ram.byteLength)
  const read = (address: number, width: 1 | 2 | 4) => {
    const at = address - MAIN_RAM_START
    if (width === 1) return view.getUint8(at)
    return width === 2 ? view.getUint16(at, true) : view.getUint32(at, true)
  }
  const adapter = read(symbol(numbers, 'sAdapters'), 4)
  const proc = symbol(numbers, 'BattleServer_ProcSelectAction')
  const servers = findServers(ram, MAIN_RAM_START, proc, numbers.battle)
  log(`servers waiting for the actions: ${servers.map(hex).join(' ') || 'none'}`)
  const [server] = servers
  if (servers.length !== 1 || server === undefined) throw new Error('need exactly one server')
  const { single, monIds } = numbers.battle
  const near = frontMon(read, server, numbers.battle, clientOf(single, 'near'))
  const far = frontMon(read, server, numbers.battle, clientOf(single, 'far'))
  for (const [side, mon] of [
    ['near', near],
    ['far', far],
  ] as const) {
    log(
      `${side}: ${speciesName(mon.species)} L${String(mon.level)} mon ID ${String(mon.monId)}, HP ${String(mon.hp)}/${String(mon.maxHp)} at ${hex(mon.address)}`,
    )
    log(frontIdLine(side, mon.monId, monIds, clientOf(single, side)))
  }
  const partyOf = (side: Side, team: readonly WrittenPkm[] | undefined): PartyReading => {
    const client = clientOf(single, side)
    const mons = partyMons(read, server, numbers.battle, client)
    const none = { item: numbers.pkm.items.ITEM_NONE, ability: numbers.pkm.abilities.ABILITY_NONE }
    mons.forEach((mon, i) => {
      log(partyMonLine(side, i, mon, none))
    })
    log(partyLine(side, mons, team))
    return { client, slots: partySlotsAt(read, server, numbers.battle, client).address, mons }
  }
  const parties = { near: partyOf('near', written?.player), far: partyOf('far', written?.opponent) }
  return { adapter, server, near, far, parties }
}
