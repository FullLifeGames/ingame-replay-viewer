import { describe, expect, it } from 'vitest'

import {
  battlePos,
  frontMon,
  findServers,
  partyMons,
  partySlotsAt,
  singleBattlePos,
  slotAddress,
} from './battle-mons'
import { BATTLE, ONE_CLIENT_TWICE, SWAPPED_SINGLE } from './battle-mons.fixtures'
import type { ReadRam } from './ram-check'

// Invented addresses: the battle's structs in a RAM of their own, and a step function at an
// address no game uses.
const BASE = 0x02000000
const PROC = 0x021357a0
const SERVER = 0x02000100
const MODULE = 0x02000400
const CLIENT_CON = 0x02000420
const SERVER_CON = CLIENT_CON + 0x90
const NEAR = 0x02000800
const FAR = 0x02000a00
const SECOND = 0x02000c00
const THIRD = 0x02000e00

function memory() {
  const bytes = new Uint8Array(0x2000)
  const view = new DataView(bytes.buffer)
  const put = (address: number, value: number, width: 1 | 2 | 4) => {
    const at = address - BASE
    if (width === 1) view.setUint8(at, value)
    else if (width === 2) view.setUint16(at, value, true)
    else view.setUint32(at, value, true)
  }
  put(SERVER + 0x0c, PROC + 1, 4)
  put(SERVER + 0x08, 7, 4)
  put(SERVER + 0x18, MODULE, 4)
  put(SERVER + 0x1c, SERVER_CON, 4)
  put(MODULE + 0x10, SERVER, 4)
  put(CLIENT_CON + 0x8c, MODULE, 4)
  put(SERVER_CON + 0x8c, MODULE, 4)
  put(SERVER_CON, 1, 4)
  put(CLIENT_CON + 0x0c + 0x04, NEAR, 4)
  put(CLIENT_CON + 0x0c + 0x20 + 0x04, FAR, 4)
  put(CLIENT_CON + 0x0c, 3, 1)
  put(CLIENT_CON + 0x0c + 0x04 + 4, SECOND, 4)
  put(CLIENT_CON + 0x0c + 0x04 + 8, THIRD, 4)
  put(CLIENT_CON + 0x0c + 0x20, 1, 1)
  for (const [mon, species, hp, maxHp, level, monId, item, ability] of [
    [NEAR, 25, 33, 40, 17, 4, 210, 9],
    [FAR, 133, 30, 30, 18, 9, 0, 50],
    [SECOND, 7, 41, 41, 20, 5, 13, 44],
    [THIRD, 52, 0, 35, 19, 6, 88, 101],
  ] as const) {
    put(mon + 0x02, species, 2)
    put(mon + 0x0a, item, 2)
    put(mon + 0x0e, ability, 2)
    put(mon + 0x04, hp, 2)
    put(mon + 0x06, maxHp, 2)
    put(mon + 0x1c, level, 1)
    put(mon + 0x1e, monId, 1)
  }
  // Decoys: the proc word with another step, and one without the Thumb bit and no main module.
  put(0x0200020c, PROC + 1, 4)
  put(0x02000208, 5, 4)
  put(0x0200030c, PROC, 4)
  put(0x02000308, 7, 4)
  const read: ReadRam = (address, width) => {
    const at = address - BASE
    if (width === 1) return view.getUint8(at)
    return width === 2 ? view.getUint16(at, true) : view.getUint32(at, true)
  }
  return { bytes, read, put }
}

// Scene: the server and the Pokémon live on the game's heap, so the page finds the server by its
// step function and follows pointers from there, checking each link.
describe('findServers', () => {
  it('finds each word that holds the step function, Thumb bit or not, beside the waiting step', () => {
    expect(findServers(memory().bytes, BASE, PROC, BATTLE)).toEqual([SERVER, 0x02000300])
  })
})

describe('frontMon', () => {
  it("reads the client's front Pokémon from the clients' poke container", () => {
    const { read } = memory()
    expect(frontMon(read, SERVER, BATTLE, 1)).toEqual({
      address: FAR,
      monId: 9,
      species: 133,
      hp: 30,
      maxHp: 30,
      level: 18,
    })
    expect(frontMon(read, SERVER, BATTLE, 0)).toMatchObject({ monId: 4, species: 25, hp: 33 })
  })

  it('refuses a server whose main module does not point back to it', () => {
    expect(() => frontMon(memory().read, 0x02000300, BATTLE, 0)).toThrow(/point back/)
  })

  it("refuses a container that is the server's own, or of another main module", () => {
    const own = memory()
    own.put(CLIENT_CON, 1, 4)
    expect(() => frontMon(own.read, SERVER, BATTLE, 0)).toThrow(/server's/)
    const other = memory()
    other.put(CLIENT_CON + 0x8c, 0x02000500, 4)
    expect(() => frontMon(other.read, SERVER, BATTLE, 0)).toThrow(/main module/)
  })
})

// Scene: the readings of a run without a save hold each side's whole party as the battle copied
// it, to compare with the party the park wrote.
describe('partyMons', () => {
  it("reads every Pokémon of the client's party in the clients' container, in party order", () => {
    const { read } = memory()
    const one = (species: number, level: number, hp: number, maxHp: number) => ({
      species,
      level,
      hp,
      maxHp,
    })
    expect(partyMons(read, SERVER, BATTLE, 0)).toEqual([
      { ...one(25, 17, 33, 40), address: NEAR, monId: 4, item: 210, ability: 9 },
      { ...one(7, 20, 41, 41), address: SECOND, monId: 5, item: 13, ability: 44 },
      { ...one(52, 19, 0, 35), address: THIRD, monId: 6, item: 88, ability: 101 },
    ])
    expect(partyMons(read, SERVER, BATTLE, 1).map((mon) => mon.species)).toEqual([133])
  })

  it('refuses a count above the slots, and a Pokémon outside main RAM', () => {
    const many = memory()
    many.put(CLIENT_CON + 0x0c, 7, 1)
    expect(() => partyMons(many.read, SERVER, BATTLE, 0)).toThrow(
      "a client's party counts more Pokémon than its slots",
    )
    const outside = memory()
    outside.put(CLIENT_CON + 0x0c + 0x04 + 8, 0x0100, 4)
    expect(() => partyMons(outside.read, SERVER, BATTLE, 0)).toThrow(
      "a client's Pokémon 2 lies outside main RAM",
    )
  })
})

// Scene: the switches scene's run reads each party slot's Pokémon at every mark (#108, D9): the
// slots stay where they are, and a send-in swaps the pointers in them.
describe('partySlotsAt', () => {
  it("gives the address of the party's first slot and how many hold a Pokémon", () => {
    const { read } = memory()
    expect(partySlotsAt(read, SERVER, BATTLE, 0)).toEqual({
      address: CLIENT_CON + 0x0c + 0x04,
      count: 3,
    })
    expect(partySlotsAt(read, SERVER, BATTLE, 1)).toEqual({
      address: CLIENT_CON + 0x0c + 0x20 + 0x04,
      count: 1,
    })
  })

  it('gives each slot’s address from the first, a pointer apart', () => {
    const { address } = partySlotsAt(memory().read, SERVER, BATTLE, 0)
    expect([0, 1, 2].map((i) => slotAddress(address, i))).toEqual([
      address,
      address + 4,
      address + 8,
    ])
  })
})

// Scene: the moment's positions follow the single battle's setup, not the client ID. Both setups
// are invented: in the three clients' one, client 0 stands at position 1, client 1 at 2 and
// client 2 at 0; the other holds three clients with the first two swapped.
describe('singleBattlePos', () => {
  it("puts each client's Pokémon at the position its setup gives it", () => {
    expect([0, 1, 2].map((client) => singleBattlePos(BATTLE.single, client))).toEqual([1, 2, 0])
    expect([0, 1, 2].map((client) => singleBattlePos(SWAPPED_SINGLE, client))).toEqual([1, 0, 2])
  })

  it('refuses a client outside the count', () => {
    expect(() => singleBattlePos(SWAPPED_SINGLE, 3)).toThrow(/no such client/)
    expect(() => singleBattlePos(SWAPPED_SINGLE, -1)).toThrow(/no such client/)
    expect(() => singleBattlePos(SWAPPED_SINGLE, 0.5)).toThrow(/no such client/)
    expect(() => singleBattlePos(ONE_CLIENT_TWICE, 0)).toThrow(/no such client/)
  })
})

// Scene: a double's near right Pokémon stands at its client's second position. In the invented
// double of three clients, client 2 stands at positions 0 and 4, client 0 at 1 and 3, client 1 at
// 2 and 5.
describe('battlePos', () => {
  it("walks the setup's positions to a client's first and second one", () => {
    expect([0, 1].map((index) => battlePos(BATTLE.double, 2, index))).toEqual([0, 4])
    expect([0, 1].map((index) => battlePos(BATTLE.double, 0, index))).toEqual([1, 3])
    expect([0, 1].map((index) => battlePos(BATTLE.double, 1, index))).toEqual([2, 5])
  })

  it("gives a single's one position as singleBattlePos does", () => {
    expect([0, 1, 2].map((client) => battlePos(BATTLE.single, client, 0))).toEqual([1, 2, 0])
  })

  it('refuses a third position, a client outside the count and an index that is no whole number', () => {
    expect(() => battlePos(BATTLE.double, 2, 2)).toThrow(/no such position/)
    expect(() => battlePos(BATTLE.single, 2, 1)).toThrow(/no such position/)
    expect(() => battlePos(BATTLE.double, 3, 0)).toThrow(/no such position/)
    expect(() => battlePos(BATTLE.double, 0, -1)).toThrow(/no such position/)
    expect(() => battlePos(BATTLE.double, 0, 0.5)).toThrow(/no such position/)
  })
})
