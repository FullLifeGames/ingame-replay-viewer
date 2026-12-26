// The battle in an invented main RAM for the specs of live play on the Gen 5 page (#241): the server
// that waits for the actions, its main module, and the clients' container with each Pokémon by its
// mon ID. Every address and number is invented.
import { clientOf } from '../../gen5/backend/slots'
import { offsetOf } from '../../gen5/battle-mons'
import type { BattleNumbers, Bw2Numbers, Bw2Symbol, StructLayout } from '../../gen5/bw2-numbers'
import { MAIN_RAM_START } from '../../gen5/main-ram'

/** The server's step while it waits for the actions. */
export const SERVER_STEP: Bw2Symbol = {
  ...{ name: 'BattleServer_ProcSelectAction', kind: 'function', address: 0x021357a0 },
  ...{ module: 'ov1' },
}

const SERVER = MAIN_RAM_START + 0x100
const MODULE = MAIN_RAM_START + 0x140
const CONTAINER = MAIN_RAM_START + 0x200
const CLIENT = MAIN_RAM_START + 0x800
const MONS = MAIN_RAM_START + 0x10000
/** The bytes from one Pokémon to the next, and the low part of main RAM that the server lies in. */
const MON_ROOM = 0x200
const LOW = 0x1000

/** Where the Pokémon `monId` lies. */
export const monAddressOf = (monId: number): number => MONS + monId * MON_ROOM

/** The place of the pointer to the Pokémon `monId` in the clients' container. */
export const monPointerOf = ({ pokeCon }: BattleNumbers, monId: number): number =>
  CONTAINER + offsetOf(pokeCon, 'mons', 'BtlPokeCon') + 4 * monId

/** Where the near client keeps the pointer to the actions of its open menu. */
export const procActionAt = ({ skip }: Bw2Numbers): number =>
  CLIENT + offsetOf(skip.layouts.BtlClient, 'procAction', 'the battle')

/** The words of the battle by their address. */
export function battleWords({ battle, skip }: Bw2Numbers): [number, number][] {
  const at = (base: number, layout: StructLayout, field: string) =>
    base + offsetOf(layout, field, 'the battle')
  const { server, mainModule, pokeCon, monCore, monIds } = battle
  const ids = monIds.firstByClient.flatMap((first) => [0, 1, 2, 3, 4, 5].map((i) => first + i))
  const near = clientOf(battle.single, 'near')
  const held = ids.filter((id) => 4 * (id + 1) <= (pokeCon.fields.mons?.size ?? 0))
  return [
    [at(SERVER, server, 'proc'), SERVER_STEP.address],
    [at(SERVER, server, 'seq'), battle.waitSelectSeq],
    [at(SERVER, server, 'mainModule'), MODULE],
    [at(SERVER, server, 'pokeCon'), CONTAINER + pokeCon.size],
    [at(MODULE, mainModule, 'server'), SERVER],
    [at(CONTAINER, pokeCon, 'mainModule'), MODULE],
    [at(MODULE, skip.layouts.BtlMainModule, 'clients') + 4 * near, CLIENT],
    [at(CLIENT, skip.layouts.BtlClient, 'mainModule'), MODULE],
    ...held.flatMap((id): [number, number][] => [
      [monPointerOf(battle, id), monAddressOf(id)],
      [at(monAddressOf(id), monCore, 'monId'), id],
    ]),
  ]
}

/** The low part of main RAM as the bytes of `words`. */
function mainRamOf(words: ReadonlyMap<number, number>): Uint8Array {
  const bytes = new Uint8Array(LOW)
  const view = new DataView(bytes.buffer)
  for (const [address, word] of words) {
    const at = address - MAIN_RAM_START
    if (at + 4 <= LOW) view.setUint32(at, word, true)
  }
  return bytes
}

/** The page's two readers over a main RAM of `words`, which a spec may change. */
export const memoryOf = (words: ReadonlyMap<number, number>) => ({
  read: (address: number) => words.get(address) ?? 0,
  mainRam: () => mainRamOf(words),
})
