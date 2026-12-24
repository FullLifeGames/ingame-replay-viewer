// Finds the battle server and the Pokémon in DS main RAM for the Gen 5 spike (#72). Both live on
// the game's heap, so their addresses change from battle to battle. The server is found by its
// step function, and from it a chain of pointers leads to the clients' poke container
// (pokebw2: src/battle/btl_server.c, src/battle/btl_main.c, include/battle/btl_main.h). Each link
// is checked before it is followed. From the container come a client's front Pokémon and, for the
// direct start's readings (#97), its whole party as the battle copied it. The layouts come from
// build/gen5/bw2.json.
import type {
  BattleNumbers,
  BattleSetup,
  Bw2Symbol,
  FieldLayout,
  StructLayout,
} from './bw2-numbers.ts'
import { inMainRam, MAIN_RAM_START } from './main-ram.ts'
import type { ReadRam } from './ram-check.ts'

/** A Pokémon of the clients' poke container, as the client sees it. */
export interface BattleMonReading {
  address: number
  monId: number
  species: number
  hp: number
  maxHp: number
  level: number
}

/** A Pokémon of a client's party: the core's values and its held item and ability. */
export interface PartyMonReading extends BattleMonReading {
  item: number
  ability: number
}

/** `field` of `layout`; throws by name when the layout of `what` has none. */
export function fieldOf(layout: StructLayout, field: string, what: string): FieldLayout {
  const found = layout.fields[field]
  if (found === undefined) throw new Error(`the layout of ${what} has no field ${field}`)
  return found
}

/** The offset of `field` in `layout`; throws by name when the layout of `what` has none. */
export const offsetOf = (layout: StructLayout, field: string, what: string) =>
  fieldOf(layout, field, what).offset

/** The DS addresses where a server's step is `proc` (a Thumb function, so the word may carry
 * bit 0) and its seq the wait for the actions. `ram` is main RAM from `base`. */
export function findServers(
  ram: Uint8Array,
  base: number,
  proc: number,
  battle: BattleNumbers,
): number[] {
  const procAt = offsetOf(battle.server, 'proc', 'BtlServer')
  const seqAt = offsetOf(battle.server, 'seq', 'BtlServer')
  const view = new DataView(ram.buffer, ram.byteOffset, ram.byteLength)
  const found: number[] = []
  const last = ram.byteLength - Math.max(procAt, seqAt) - 4
  for (let at = 0; at <= last; at += 4) {
    const word = view.getUint32(at + procAt, true)
    if ((word | 1) !== (proc | 1)) continue
    if (view.getUint32(at + seqAt, true) === battle.waitSelectSeq) found.push(base + at)
  }
  return found
}

/** What the battle that waits for the actions is found by. */
export interface WaitingNumbers {
  readonly battle: BattleNumbers
  readonly symbols: Readonly<Partial<Record<string, Pick<Bw2Symbol, 'address'>>>>
}

/** The address of the one server in `ram`, all of main RAM, that waits for the actions. */
export function waitingServer(ram: Uint8Array, { battle, symbols }: WaitingNumbers): number {
  const proc = symbols.BattleServer_ProcSelectAction?.address
  if (proc === undefined) throw new Error('bw2.json names no BattleServer_ProcSelectAction')
  const [server, another] = findServers(ram, MAIN_RAM_START, proc, battle)
  if (server === undefined || another !== undefined) {
    throw new Error('main RAM does not hold exactly one server waiting for the actions')
  }
  return server
}

/** The clients' poke container, the one before the server's in the main module, checked. */
export function clientCon(read: ReadRam, server: number, battle: BattleNumbers): number {
  const field = (layout: StructLayout, name: string, what: string, at: number) =>
    read(at + offsetOf(layout, name, what), 4)
  const mainModule = field(battle.server, 'mainModule', 'BtlServer', server)
  const back = inMainRam(mainModule)
    ? field(battle.mainModule, 'server', 'BtlMainModule', mainModule)
    : undefined
  if (back !== server) {
    throw new Error('the main module does not point back to its server')
  }
  const serverCon = field(battle.server, 'pokeCon', 'BtlServer', server)
  const con = serverCon - battle.pokeCon.size
  if (field(battle.pokeCon, 'mainModule', 'BtlPokeCon', con) !== mainModule) {
    throw new Error("the clients' container belongs to another main module")
  }
  if (field(battle.pokeCon, 'forServer', 'BtlPokeCon', con) !== 0) {
    throw new Error("the container before the server's is a server's too, not the clients'")
  }
  return con
}

/** The BattleParty of `clientId` in the clients' container, reached from the server. */
function partyOf(read: ReadRam, server: number, battle: BattleNumbers, clientId: number): number {
  const con = clientCon(read, server, battle)
  return con + offsetOf(battle.pokeCon, 'parties', 'BtlPokeCon') + clientId * battle.party.size
}

/** Bytes a party slot takes: a pointer to its BattleMon. */
const SLOT_BYTES = 4

/** The address of party slot `i`, from the address of the first (`partySlotsAt`). */
export const slotAddress = (first: number, i: number) => first + i * SLOT_BYTES

/** The slots of `clientId`'s party in the clients' container, in party order: the DS address of
 * the first (each slot a pointer to a BattleMon) and how many hold a Pokémon (a byte), checked
 * against the slots' room. A send-in swaps two of these pointers (BattleParty_Swap). */
export function partySlotsAt(
  read: ReadRam,
  server: number,
  battle: BattleNumbers,
  clientId: number,
): { address: number; count: number } {
  const party = partyOf(read, server, battle, clientId)
  const count = read(party + offsetOf(battle.party, 'count', 'BattleParty'), 1)
  const slots = fieldOf(battle.party, 'mons', 'BattleParty')
  if (count * SLOT_BYTES > slots.size) {
    throw new Error("a client's party counts more Pokémon than its slots")
  }
  return { address: party + slots.offset, count }
}

/** A reader of the core of the Pokémon at `address`, checked to lie in main RAM; `what` names it
 * in the error. */
function coreAt(read: ReadRam, address: number, battle: BattleNumbers, what: string) {
  if (!inMainRam(address)) throw new Error(`${what} lies outside main RAM`)
  return (name: string, width: 1 | 2) =>
    read(address + offsetOf(battle.monCore, name, 'BattleMonCore'), width)
}

function monAt(read: ReadRam, address: number, battle: BattleNumbers, what: string) {
  const core = coreAt(read, address, battle, what)
  const reading: BattleMonReading = {
    address,
    monId: core('monId', 1),
    species: core('species', 2),
    hp: core('hp', 2),
    maxHp: core('maxHP', 2),
    level: core('level', 1),
  }
  return reading
}

/** The front Pokémon of `clientId`'s party in the clients' container, reached from the server. */
export function frontMon(
  read: ReadRam,
  server: number,
  battle: BattleNumbers,
  clientId: number,
): BattleMonReading {
  const party = partyOf(read, server, battle, clientId)
  const address = read(party + offsetOf(battle.party, 'mons', 'BattleParty'), 4)
  return monAt(read, address, battle, "a client's front Pokémon")
}

/** Every Pokémon of `clientId`'s party in the clients' container, in party order: each slot's
 * Pokémon (`partySlotsAt`). */
export function partyMons(
  read: ReadRam,
  server: number,
  battle: BattleNumbers,
  clientId: number,
): PartyMonReading[] {
  const slots = partySlotsAt(read, server, battle, clientId)
  return Array.from({ length: slots.count }, (_, i) => {
    const address = read(slotAddress(slots.address, i), SLOT_BYTES)
    const what = `a client's Pokémon ${String(i)}`
    const core = coreAt(read, address, battle, what)
    const mon: PartyMonReading = {
      ...monAt(read, address, battle, what),
      item: core('heldItem', 2),
      ability: core('baseAbility', 2),
    }
    return mon
  })
}

/** The address of the Pokémon `monId` in the clients' container `con`, which keeps a pointer to each
 * by its mon ID for the whole battle; undefined where another Pokémon or none stands there. */
export function monById(
  read: ReadRam,
  con: number,
  battle: BattleNumbers,
  monId: number,
): number | undefined {
  const mons = fieldOf(battle.pokeCon, 'mons', 'BtlPokeCon')
  if ((monId + 1) * SLOT_BYTES > mons.size) return undefined
  const address = read(slotAddress(con + mons.offset, monId), SLOT_BYTES)
  if (!inMainRam(address, battle.mon.size)) return undefined
  return coreAt(read, address, battle, 'a Pokémon')('monId', 1) === monId ? address : undefined
}

/** The battle position of a client's `index`-th Pokémon in front: the setup's `index`-th
 * position that names the client, as GetClientBattlePos walks them. */
export function battlePos(setup: BattleSetup, clientId: number, index: number): number {
  const whole = [clientId, index].every((n) => Number.isInteger(n) && n >= 0)
  const known = whole && clientId < setup.clientCount
  const pos = known
    ? setup.posClientIds.flatMap((id, at) => (id === clientId ? [at] : []))[index]
    : undefined
  if (pos === undefined)
    throw new RangeError('The battle has no such client or no such position of it.')
  return pos
}
