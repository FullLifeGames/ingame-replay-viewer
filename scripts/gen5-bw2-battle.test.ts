import { describe, expect, it } from 'vitest'

import { JOIN_MEMBERS, JOIN_MOVE_MEMBERS } from '../src/gen5/foe-join'
import { battleNumbers } from './gen5-bw2-battle'
import { BATTLE_SOURCES as SOURCES } from './gen5-bw2-battle.fixtures'

// The reader's invented sources are in gen5-bw2-battle.fixtures.ts.

// Scene: the page follows pointers from the server to the Pokémon at offsets from the structs.
describe('battleNumbers', () => {
  it('lays out the structs on the way, the cut ones up to the member the spike reads', () => {
    const battle = battleNumbers(SOURCES)
    expect(battle.server.fields.pokeCon).toEqual({ offset: 8, size: 4 })
    expect(battle.server.upTo).toBe('pokeCon')
    expect(battle.mainModule.fields.server).toEqual({ offset: 4, size: 4 })
    expect(battle.pokeCon.size).toBe(0x2c)
    expect(battle.pokeCon.fields.forServer).toEqual({ offset: 0, size: 4 })
    expect(battle.pokeCon.fields['parties.mons']).toEqual({ offset: 12, size: 12 })
    expect(battle.party.size).toBe(0x10)
    expect(battle.monCore.fields.monId).toEqual({ offset: 10, size: 1 })
    expect(battle.waitSelectSeq).toBe(5)
  })

  // Scene: the page writes Transform's moves into the battle's copy of the Pokémon in place (#241).
  it("lays out a Pokémon's move slots and its move count, and one slot", () => {
    const { mon, moveWork } = battleNumbers(SOURCES)
    expect(mon.fields.moves).toEqual({ offset: 40, size: 3 * moveWork.size })
    expect(moveWork.size).toBe(44)
    expect(moveWork.fields.linked).toEqual({ offset: 0, size: 2 })
    expect(moveWork.fields['surface.id']).toEqual({ offset: 4, size: 4 })
    expect(moveWork.fields['surface.pp']).toEqual({ offset: 16, size: 4 })
    expect(moveWork.fields['surface.maxPP']).toEqual({ offset: 12, size: 4 })
    expect(moveWork.fields['truth.id']).toEqual({ offset: 24, size: 4 })
    expect(mon.fields['moves.surface.id']).toEqual({ offset: 44, size: 4 })
    expect(mon.fields.moveCount).toEqual({ offset: 204, size: 4 })
  })

  // Scene: Roar drags out a foe's Pokémon that was not there at the start (#269), and the page
  // writes it over the party's placeholder, its form with it.
  it("lays out every member that a foe's join writes, the form as the last one", () => {
    const { mon, moveWork } = battleNumbers(SOURCES)
    expect(mon.upTo).toBe('form')
    expect(mon.fields.form).toEqual({ offset: 208, size: 2 })
    expect(mon.fields['core.baseForm']).toEqual({ offset: 24, size: 4, bit: 9, bits: 6 })
    expect(mon.fields['core.src']).toEqual({ offset: 32, size: 4 })
    expect(JOIN_MEMBERS.filter((member) => mon.fields[member] === undefined)).toEqual([])
    expect(JOIN_MOVE_MEMBERS.filter((member) => moveWork.fields[member] === undefined)).toEqual([])
  })

  it('refuses a Pokémon or a move slot without a member that the join writes, by name', () => {
    const without = (from: string, to: string) => ({
      ...SOURCES,
      pokeparamH: SOURCES.pokeparamH.replace(from, to),
    })
    expect(() => battleNumbers(without('u16 weight;', 'u16 heft;'))).toThrow(/weight/)
    expect(() => battleNumbers(without('PartyPkm *src;', 'PartyPkm *from;'))).toThrow(/core\.src/)
    expect(() => battleNumbers(without('u32 ppUp;', 'u32 ups;'))).toThrow(/truth\.ppUp/)
  })

  it('refuses a move slot without the flag that joins its layers, by name', () => {
    const pokeparamH = SOURCES.pokeparamH.replace('u16 linked;', 'u16 joined;')
    expect(() => battleNumbers({ ...SOURCES, pokeparamH })).toThrow(/linked/)
  })

  // Scene: a single battle's positions come from its setup, not from the client IDs.
  it("reads the single battle's clients and the client at each position as its setup writes them", () => {
    expect(battleNumbers(SOURCES).single).toEqual({
      clientCount: 4,
      posClientIds: [1, 2, 0, 3],
      clients: { player: 2, opponent: 3 },
    })
  })

  // Scene: a double's near right Pokémon stands at its client's second position, which the
  // double's setup gives, not the single's.
  it("reads the double battle's clients and its two positions per client from its own setup", () => {
    expect(battleNumbers(SOURCES).double).toEqual({
      clientCount: 4,
      posClientIds: [1, 2, 3, 0, 2, 0, 1, 3],
      clients: { player: 3, opponent: 2 },
    })
  })

  it("refuses a double's setup that is missing or puts a client at one position only", () => {
    const mainC = (from: string, to: string) => ({
      ...SOURCES,
      mainC: SOURCES.mainC.replace(from, to),
    })
    expect(() => battleNumbers(mainC('BOOL BtlMain_SetupAloneDouble', 'BOOL Other'))).toThrow(
      /BtlMain_SetupAloneDouble/,
    )
    expect(() => battleNumbers(mainC('posClientIds[5] = 0', 'posClientIds[5] = 2'))).toThrow(
      /BtlMain_SetupAloneDouble puts a client of the count at too few or too many positions/,
    )
  })

  // Scene: a spread move's animation names no target position.
  it('reads the position of no Pokémon', () => {
    expect(battleNumbers(SOURCES).posNone).toBe(11)
    const posH = SOURCES.posH.replace('BTL_POS_NONE', 'BTL_POS_EMPTY')
    expect(() => battleNumbers({ ...SOURCES, posH })).toThrow(/BTL_POS_NONE/)
  })

  it("gives each client's first mon ID and the count of mon IDs per client", () => {
    expect(battleNumbers(SOURCES).monIds).toEqual({ firstByClient: [14, 2, 26], perClient: 8 })
  })

  it("refuses a player's or an opponent's client outside the count", () => {
    const outside = SOURCES.mainC.replace(
      'clients[3] = BattleClient_Create(mainModule, 6, 3)',
      'clients[5] = BattleClient_Create(mainModule, 6, 5)',
    )
    expect(() => battleNumbers({ ...SOURCES, mainC: outside })).toThrow(/outside the count/)
  })

  it('refuses a setup without the function, without the count or without a position for a client', () => {
    const mainC = (from: string, to: string) => ({
      ...SOURCES,
      mainC: SOURCES.mainC.replace(from, to),
    })
    expect(() => battleNumbers(mainC('AloneSingle', 'AloneDouble'))).toThrow(
      /BtlMain_SetupAloneSingle/,
    )
    expect(() => battleNumbers(mainC('mainModule->clientCount = 4;', ''))).toThrow(
      /sets clientCount not exactly once/,
    )
    expect(() => battleNumbers(mainC('clientCount = 4', 'clientCount = 5'))).toThrow(
      /puts a client of the count at too few or too many positions/,
    )
    expect(() => battleNumbers(mainC('posClientIds[2] = 0', 'posClientIds[2] = 1'))).toThrow(
      /puts a client of the count at too few or too many positions/,
    )
    expect(() => battleNumbers(mainC('posClientIds[1]', 'posClientIds[3]'))).toThrow(/skips/)
    expect(() => battleNumbers(mainC('clientCount = 4', 'clientCount = FOUR'))).toThrow(
      /sets clientCount to no plain number/,
    )
  })

  // Scene: the backend names the weather, the condition, the stat and a substitute hit's
  // effectiveness it writes by pokebw2's name.
  it("reads the weathers, the Pokémon's conditions, its stats and the type effectiveness, and no side's or field's condition", () => {
    expect(battleNumbers(SOURCES).constants).toEqual({
      BTL_WEATHER_RAIN: 0x21,
      BTL_WEATHER_NONE: 0x20,
      BTL_WEATHER_SUN: 0x24,
      CONDITION_BURN: 17,
      CONDITION_SLEEP: 9,
      CONDITION_NONE: 12,
      BATTLEMON_SPEED_STAGE: 30,
      BATTLEMON_HP: 26,
      BATTLEMON_ATTACK: 27,
      TYPE_EFFECTIVENESS_DOUBLE: 0x2a,
    })
  })

  it('refuses a battle header without one of the prefixes or with a computed condition', () => {
    const battleH = (from: string | RegExp, to: string) => ({
      ...SOURCES,
      battleH: SOURCES.battleH.replace(from, to),
    })
    expect(() => battleNumbers(battleH(/^#define BTL_WEATHER_.*$/gm, ''))).toThrow(/BTL_WEATHER_/)
    expect(() => battleNumbers(battleH(/^#define TYPE_EFFECTIVENESS_.*$/gm, ''))).toThrow(
      /TYPE_EFFECTIVENESS_/,
    )
    expect(() => battleNumbers(battleH('CONDITION_SLEEP 9', 'CONDITION_SLEEP (1 << 3)'))).toThrow(
      /CONDITION_SLEEP/,
    )
  })

  it('refuses a BattleMon whose first member is not its core, whose offsets it borrows', () => {
    const odd = SOURCES.pokeparamH.replace(
      'BattleMonCore core; s8 boost;',
      's8 boost; BattleMonCore core;',
    )
    expect(() => battleNumbers({ ...SOURCES, pokeparamH: odd })).toThrow(
      /BattleMon starts with a member other than BattleMonCore core/,
    )
  })
})
