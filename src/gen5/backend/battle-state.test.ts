import { describe, expect, it } from 'vitest'
import { logLine } from '../../script/lines.ts'

import { buildBattleScript } from '../../script/build.ts'
import type { BattleScript } from '../../script/events.ts'
import { DOUBLES_NEXT, doublesScriptOf, NEXT, refIn, scriptOf } from '../../script/testing.ts'
import { battleState } from './battle-state.ts'
import { SWAPPED_DOUBLE } from './effect-testing.ts'
import { REPLAY_NUMBERS } from './replay.fixtures.ts'
import type { EventOf } from './rules.ts'

// The invented battle: the player's client 3 stands at position 0, the opponent's client 2 at
// position 1; client 3's mon IDs start at 40 and client 2's at 10.
const SCRIPT = scriptOf('|turn|1', '|switch|p1a: Skarmory|Skarmory, M|100/100')
const DUGTRIO = refIn(SCRIPT, 'near', 'Dugtrio')
const TYRANITAR = refIn(SCRIPT, 'far', 'Tyranitar')
const SKARMORY = refIn(SCRIPT, 'near', 'Skarmory')

/** Alice sends in Skarmory, then Gengar, then Dugtrio again. Dugtrio, Skarmory and Gengar are
 * team indices 0, 1 and 2, sent in first in that order, so their mon IDs are 40, 41 and 42. */
const SWAPS = scriptOf(
  '|turn|1',
  '|switch|p1a: Skarmory|Skarmory, M|100/100',
  '|turn|2',
  '|switch|p1a: Gengar|Gengar, M|100/100',
  '|turn|3',
  '|switch|p1a: Dugtrio|Dugtrio, M|100/100',
)
const GENGAR = refIn(SWAPS, 'near', 'Gengar')

/** Skarmory comes in and faints, Dugtrio takes the empty place, and a Skarmory comes in. The
 * script reads that one as a new team member: a log cannot send a fainted Pokémon in again. */
const FAINT = scriptOf(
  '|turn|1',
  '|switch|p1a: Skarmory|Skarmory, M|100/100',
  '|-damage|p1a: Skarmory|0 fnt',
  '|faint|p1a: Skarmory',
  '|switch|p1a: Dugtrio|Dugtrio, M|100/100',
  '|turn|2',
  '|switch|p1a: Skarmory|Skarmory, M|100/100',
)

/** The switch-ins of `script` after the leads, in log order. */
function sendInsOf(script: BattleScript): EventOf<'switchIn'>[] {
  return script.events.filter(
    (event): event is EventOf<'switchIn'> => event.kind === 'switchIn' && event.line > NEXT,
  )
}

// Scene: at the battle's start the game holds each side's lead in place, the Pokémon in party
// slot 0.
describe('the Pokémon in place', () => {
  it('gives each lead its mon ID and its position, and no other Pokémon a place', () => {
    const state = battleState(SCRIPT, REPLAY_NUMBERS.battle)
    expect(state.inPlace(DUGTRIO)).toEqual({ monId: 40, pos: 0 })
    expect(state.inPlace(TYRANITAR)).toEqual({ monId: 10, pos: 1 })
    expect(state.inPlace(SKARMORY)).toBeUndefined()
  })

  it('refuses by name a Pokémon the game does not hold in place', () => {
    const state = battleState(SCRIPT, REPLAY_NUMBERS.battle)
    expect(state.placed(DUGTRIO, 12)).toEqual({ monId: 40, pos: 0 })
    expect(() => state.placed(SKARMORY, 12)).toThrow(
      new Error('log line 13: the log names Skarmory, which the game does not hold in place'),
    )
    expect(() => state.placed({ side: 'far', index: 9 }, 12)).toThrow(
      new Error('log line 13: the log names Pokémon 9, which the game does not hold in place'),
    )
  })
})

// Scene: each send-in swaps the front's party slot with the incoming Pokémon's, as
// BattleParty_Swap does, and every Pokémon keeps the mon ID of its start slot.
describe('three send-ins on one side', () => {
  it('give the party order by mon ID after each, and the Pokémon in place follows', () => {
    const state = battleState(SWAPS, REPLAY_NUMBERS.battle)
    const [skarmory, gengar, dugtrio] = sendInsOf(SWAPS)
    expect(state.partyMonIds('near')).toEqual([40, 41, 42])
    expect(skarmory && state.sendIn(skarmory)).toEqual({
      client: 3,
      slot: 1,
      index: 0,
      out: { monId: 40, pos: 0, ref: DUGTRIO },
    })
    expect(state.partyMonIds('near')).toEqual([41, 40, 42])
    expect(state.inPlace(SKARMORY)).toEqual({ monId: 41, pos: 0 })
    expect(state.inPlace(DUGTRIO)).toBeUndefined()
    expect(gengar && state.sendIn(gengar)).toMatchObject({ slot: 2, out: { ref: SKARMORY } })
    expect(state.partyMonIds('near')).toEqual([42, 40, 41])
    expect(state.inPlace(GENGAR)).toEqual({ monId: 42, pos: 0 })
    expect(dugtrio && state.sendIn(dugtrio)).toMatchObject({ slot: 1, out: { ref: GENGAR } })
    expect(state.partyMonIds('near')).toEqual([40, 42, 41])
    expect(state.inPlace(DUGTRIO)).toEqual({ monId: 40, pos: 0 })
    expect(state.partyMonIds('far')).toEqual([10])
  })
})

// Scene: a fainted Pokémon keeps its place, at HP 0, until the next send-in, which sends
// nothing back.
describe('a faint', () => {
  it('takes the HP to 0 and leaves the place to the send-in, which sends nothing back', () => {
    const state = battleState(FAINT, REPLAY_NUMBERS.battle)
    const [skarmory, dugtrio] = sendInsOf(FAINT)
    if (skarmory) state.sendIn(skarmory)
    state.follow({ kind: 'faint', line: 0, who: SKARMORY })
    expect(state.hpOf(SKARMORY)).toBe(0)
    expect(state.hpOf(DUGTRIO)).toBe(100)
    expect(state.inPlace(SKARMORY)).toEqual({ monId: 41, pos: 0 })
    expect(dugtrio && state.sendIn(dugtrio)).toEqual({ client: 3, slot: 1, index: 0 })
    expect(state.inPlace(DUGTRIO)).toEqual({ monId: 40, pos: 0 })
  })
})

// Scene: the log and the game's party disagree; the state refuses by line and species (lane
// plan D1).
describe('a send-in the game cannot follow', () => {
  const [skarmoryIn, afterFaint, again] = sendInsOf(FAINT)
  const at = (event: { line: number } | undefined) => logLine(Number(event?.line))

  it('refuses a Pokémon the side’s party does not hold', () => {
    const state = battleState(SCRIPT, REPLAY_NUMBERS.battle)
    const nine = skarmoryIn && { ...skarmoryIn, who: { side: 'near' as const, index: 9 } }
    expect(() => nine && state.sendIn(nine)).toThrow(
      new Error(`${at(nine)}: the near side’s party holds no Pokémon 9`),
    )
  })

  it('refuses a Pokémon that fainted', () => {
    const state = battleState(FAINT, REPLAY_NUMBERS.battle)
    if (skarmoryIn) state.sendIn(skarmoryIn)
    state.follow({ kind: 'faint', line: 0, who: SKARMORY })
    const backAfterFaint = afterFaint && { ...afterFaint, replaces: SKARMORY }
    expect(() => backAfterFaint && state.sendIn(backAfterFaint)).toThrow(
      new Error(
        `${at(afterFaint)}: the log sends back Skarmory; the game holds Skarmory, which fainted`,
      ),
    )
    if (afterFaint) state.sendIn(afterFaint)
    const fainted = again && { ...again, who: SKARMORY }
    expect(() => fainted && state.sendIn(fainted)).toThrow(
      new Error(`${at(fainted)}: the log sends in Skarmory, which fainted`),
    )
  })

  it('refuses a Pokémon sent back that is not the one in place', () => {
    const state = battleState(SWAPS, REPLAY_NUMBERS.battle)
    const [, gengar] = sendInsOf(SWAPS)
    const offFront = gengar && { ...gengar, replaces: SKARMORY }
    expect(() => offFront && state.sendIn(offFront)).toThrow(
      new Error(`${at(offFront)}: the log sends back Skarmory; the game holds Dugtrio in place`),
    )
    const nothingBack = afterFaint && { ...afterFaint, who: SKARMORY }
    expect(() => nothingBack && state.sendIn(nothingBack)).toThrow(
      new Error(
        `${at(nothingBack)}: the log sends back no Pokémon; the game holds Dugtrio in place`,
      ),
    )
  })
})

// Scene: the game holds every Pokémon at 100 of 100 and moves its HP by the log's HP on the
// scale of 100, each change from where the game stands.
describe('hpTo', () => {
  it('takes the game’s HP down or up to the logged HP on the scale, and gives nothing when it stays', () => {
    const state = battleState(SCRIPT, REPLAY_NUMBERS.battle)
    expect(state.hpTo(TYRANITAR, { hp: 60, max: 100 })).toEqual({
      command: 'SC_OP_SUBTRACT_HP',
      args: [10, 40],
    })
    expect(state.hpOf(TYRANITAR)).toBe(60)
    expect(state.hpTo(TYRANITAR, { hp: 66, max: 100 })).toEqual({
      command: 'SC_OP_ADD_HP',
      args: [10, 6],
    })
    expect(state.hpTo(TYRANITAR, { hp: 66, max: 100 })).toBeUndefined()
    expect(state.hpTo(DUGTRIO, { hp: 205, max: 341 })).toEqual({
      command: 'SC_OP_SUBTRACT_HP',
      args: [40, 40],
    })
    expect(state.hpTo(SKARMORY, { hp: 1, max: 100 })).toEqual({
      command: 'SC_OP_SUBTRACT_HP',
      args: [41, 99],
    })
  })
})

// The invented double: the player's client 3 stands at positions 1 and 2, the opponent's client 2
// at positions 0 and 3 (BtlMain_SetupAloneDouble's own order in the fixture). Alice's Dugtrio and
// Skarmory lead from party slots 0 and 1, mon IDs 40 and 41; Gengar waits in slot 2, mon ID 42.
describe('the Pokémon in place in a double', () => {
  const doubleOf = (...lines: string[]) => doublesScriptOf('|turn|1', ...lines)
  const LEFT_IN = doubleOf('|switch|p1a: Gengar|Gengar, M|100/100')
  const dugtrio = refIn(LEFT_IN, 'near', 'Dugtrio')
  const skarmory = refIn(LEFT_IN, 'near', 'Skarmory')
  const gengar = refIn(LEFT_IN, 'near', 'Gengar')
  const sendInAt = (script: BattleScript, line: number) =>
    script.events.find(
      (event): event is EventOf<'switchIn'> => event.kind === 'switchIn' && event.line === line,
    )

  // GetClientBattlePos: a client's n-th position in front is its n-th position of the setup.
  it('gives both front Pokémon of each side their positions from the double’s setup', () => {
    const state = battleState(LEFT_IN, REPLAY_NUMBERS.battle)
    expect(state.inPlace(dugtrio)).toEqual({ monId: 40, pos: 1 })
    expect(state.inPlace(skarmory)).toEqual({ monId: 41, pos: 2 })
    expect(state.inPlace(refIn(LEFT_IN, 'far', 'Tyranitar'))).toEqual({ monId: 10, pos: 0 })
    expect(state.inPlace(refIn(LEFT_IN, 'far', 'Zapdos'))).toEqual({ monId: 11, pos: 3 })
    expect(state.inPlace(gengar)).toBeUndefined()
  })

  // ServerControl_SwitchInCore: BattleParty_Swap(party, position index, slot).
  it('swaps a switch into the left with slot 0 and leaves the right one in slot 1', () => {
    const state = battleState(LEFT_IN, REPLAY_NUMBERS.battle)
    const event = sendInAt(LEFT_IN, DOUBLES_NEXT + 1)
    expect(event && state.sendIn(event)).toEqual({
      client: 3,
      slot: 2,
      index: 0,
      out: { monId: 40, pos: 1, ref: dugtrio },
    })
    expect(state.partyMonIds('near')).toEqual([42, 41, 40])
    expect(state.inPlace(gengar)).toEqual({ monId: 42, pos: 1 })
    expect(state.inPlace(skarmory)).toEqual({ monId: 41, pos: 2 })
    expect(state.inPlace(dugtrio)).toBeUndefined()
  })

  it('swaps a switch into the right with slot 1 and sends the right one back from position 2', () => {
    const script = doubleOf('|switch|p1b: Gengar|Gengar, M|100/100')
    const state = battleState(script, REPLAY_NUMBERS.battle)
    const event = sendInAt(script, DOUBLES_NEXT + 1)
    expect(event && state.sendIn(event)).toEqual({
      client: 3,
      slot: 2,
      index: 1,
      out: { monId: 41, pos: 2, ref: skarmory },
    })
    expect(state.partyMonIds('near')).toEqual([40, 42, 41])
    expect(state.inPlace(gengar)).toEqual({ monId: 42, pos: 2 })
    expect(state.inPlace(dugtrio)).toEqual({ monId: 40, pos: 1 })
    expect(state.inPlace(skarmory)).toBeUndefined()
  })

  // BtlFlowMonIter: by client, then by position index in the client. Client 2 is the far side's.
  it('walks the Pokémon standing by client, then by position index', () => {
    const state = battleState(LEFT_IN, REPLAY_NUMBERS.battle)
    expect(state.standing().map(({ monId, pos }) => [monId, pos])).toEqual([
      [10, 0],
      [11, 3],
      [40, 1],
      [41, 2],
    ])
    const swapped = battleState(LEFT_IN, SWAPPED_DOUBLE.battle)
    // The sides' clients swap, so the near side walks first, with the mon IDs of client 2.
    expect(swapped.standing().map(({ ref }) => ref.side)).toEqual(['near', 'near', 'far', 'far'])
  })

  // Scene: a side's lines and a recall in a double name the client that the double's setup creates.
  it("gives each side's client from the double's setup", () => {
    const state = battleState(LEFT_IN, SWAPPED_DOUBLE.battle)
    const { clients } = SWAPPED_DOUBLE.battle.double
    expect([state.clientOf('near'), state.clientOf('far')]).toEqual([
      clients.player,
      clients.opponent,
    ])
    expect(clients.player).not.toBe(REPLAY_NUMBERS.battle.single.clients.player)
  })

  it('sends a Pokémon into the right after a faint there, with none sent back, into slot 1', () => {
    const script = doubleOf(
      '|faint|p1b: Skarmory',
      '|upkeep',
      '|switch|p1b: Gengar|Gengar, M|100/100',
    )
    const state = battleState(script, REPLAY_NUMBERS.battle)
    state.follow({ kind: 'faint', line: 0, who: { ...skarmory, position: 'right' as const } })
    const event = sendInAt(script, DOUBLES_NEXT + 3)
    expect(event && state.sendIn(event)).toEqual({ client: 3, slot: 2, index: 1 })
    expect(state.partyMonIds('near')).toEqual([40, 42, 41])
    expect(state.inPlace(gengar)).toEqual({ monId: 42, pos: 2 })
    expect(state.inPlace(dugtrio)).toEqual({ monId: 40, pos: 1 })
  })
})

// Scene (#199): Bob's two Blissey stand in Team Preview; the first faints and the second comes in
// at full HP, which the game holds for its own Pokémon: each keeps its own HP.
describe('two alike where the first fainted', () => {
  const script = buildBattleScript(
    [
      '|gen|5',
      '|player|p1|Alice|1|',
      '|player|p2|Bob|2|',
      '|clearpoke',
      '|poke|p1|Gliscor, M|item',
      '|poke|p2|Blissey, F|item',
      '|poke|p2|Blissey, F|item',
      '|poke|p2|Skarmory, M|item',
      '|teampreview',
      '|teamsize|p1|1',
      '|teamsize|p2|3',
      '|start',
      '|switch|p1a: Gliscor|Gliscor, M|100/100',
      '|switch|p2a: Blissey|Blissey, F|100/100',
      '|faint|p2a: Blissey',
      '|switch|p2a: Blissey|Blissey, F|60/100',
    ].join('\n'),
  )

  it('keeps each one’s HP and its own mon ID', () => {
    const state = battleState(script, REPLAY_NUMBERS.battle)
    const second = script.events.findLast((event) => event.kind === 'switchIn')
    const [one, two] = [
      { side: 'far' as const, index: 0 },
      { side: 'far' as const, index: 1 },
    ]
    state.follow({ kind: 'faint', line: 0, who: one })
    if (second?.kind === 'switchIn') state.sendIn(second)

    expect(script.teams.far.map(({ name }) => name)).toEqual(['Blissey', 'Blissey', 'Skarmory'])
    expect(state.hpOf(one)).toBe(0)
    expect(state.hpOf(two)).toBeGreaterThan(0)
    expect(state.monIdOf(one)).not.toBe(state.monIdOf(two))
  })
})
