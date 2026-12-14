import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build.ts'
import type { BattleScript } from '../../script/events.ts'
import { DOUBLES_REPLAYS, REPLAYS, replayScript } from '../../script/testing.ts'
import { battleState } from './battle-state.ts'
import { effectScript } from './effect-testing.ts'
import { setOf } from './live-testing.ts'
import { buildGen5Replay, PLAYED_GENS } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import { simulatedLog } from './sim-testing.ts'

// ServerControl_CheckFainted keeps whose faint it recorded (`faintRecorded`) and puts SC_FAINT once
// for each Pokémon, whichever of the server's ways takes it down: a hit, a multi-hit, Destiny Bond
// or a count of Perish Song. The battle state keeps the same record for the writer (#202).

/** The SC_FAINT of `script`'s replay by the mon ID each names, its log's faints and its unplayed
 * events. */
function faintsOf(script: BattleScript) {
  const { blocks, fallbacks } = buildGen5Replay(script, NUMBERS, 'x-1')
  const fell = blocks.flatMap(({ commands }) =>
    commands.flatMap(({ command, args }) => (command === 'SC_FAINT' ? [args[0]] : [])),
  )
  const logged = script.events.filter(({ kind }) => kind === 'faint').length
  return { fell, logged, unplayed: fallbacks.filter(({ kind }) => kind === 'unplayed') }
}

// Scene: every test replay that Black 2 plays. No Pokémon of them comes back after its faint.
describe('the faints of the test replays', () => {
  it('give each Pokémon that fainted one SC_FAINT', { timeout: 30_000 }, () => {
    const all = [...REPLAYS, ...DOUBLES_REPLAYS]
      .map(({ id }) => ({ id, script: replayScript(id) }))
      .filter(({ script }) => PLAYED_GENS.includes(script.gen) && !script.events.some(isSwap))
    expect(all.length).toBeGreaterThan(16)
    for (const { id, script } of all) {
      const { fell, logged } = faintsOf(script)
      expect(new Set(fell).size, id).toBe(fell.length)
      expect(fell, id).toHaveLength(logged)
    }
  })
})

const isSwap = ({ kind }: { readonly kind: string }) => kind === 'swap'

/** A simulated knock-out in generation `gen`: Dugtrio's `move` on a low-level Tyranitar, which
 * readied Destiny Bond the turn before where `bond`, then both sides' next Pokémon. */
function koLog(gen: number, move: string, bond: boolean): string {
  const low = { level: move === 'Earthquake' ? 30 : 60 }
  return simulatedLog({
    gen,
    near: [setOf('Dugtrio', ['Swords Dance', move]), setOf('Skarmory', ['Swords Dance'])],
    far: [
      setOf('Tyranitar', ['Swords Dance', 'Destiny Bond'], low),
      setOf('Skarmory', ['Swords Dance']),
    ],
    rounds: [
      ['move 1', bond ? 'move 2' : 'move 1'],
      ['move 2', 'move 1'],
      ['switch 2', 'switch 2'],
    ],
  })
}

// Scene: one knock-out in the log of each generation from 2 to 5 (Generation 2 brought Destiny
// Bond): by one hit or by several, and under Destiny Bond or not. Generations 2 to 4 log the count
// before the faint and Destiny Bond's activation before its user's faint, Generation 5 the other
// way round.
describe.each([2, 3, 4, 5])('a simulated knock-out of Gen %i', (gen) => {
  it.each([
    ['one hit', 'Earthquake', false],
    ['one hit under Destiny Bond', 'Earthquake', true],
    ['several hits', 'Double Kick', false],
    ['several hits under Destiny Bond', 'Double Kick', true],
  ])('by %s gives each fainted Pokémon one SC_FAINT', (_, move, bond) => {
    const log = koLog(gen, move, bond)
    expect(log.includes('|-activate|p2a: Tyranitar|move: Destiny Bond')).toBe(bond)
    expect(log.includes('|-hitcount|')).toBe(move === 'Double Kick')
    const { fell, unplayed } = faintsOf(buildBattleScript(log))
    expect(fell).toEqual(bond ? [10, 40] : [10])
    expect(unplayed).toEqual([])
  })
})

// Scene: a Pokémon whose faint went out, and the one that comes into its place; then the same
// Pokémon again, as where a Zoroark fainted in its likeness (party-state.ts).
describe('the battle state’s record of who fell', () => {
  const script = effectScript(
    '|switch|p1a: Skarmory|Skarmory, M|100/100',
    '|switch|p1a: Dugtrio|Dugtrio, M|100/100',
  )
  const [out, back] = script.events.filter(({ kind }) => kind === 'switchIn').slice(2)
  const [dugtrio, skarmory] = [0, 1].map((index) => ({ side: 'near', index }) as const)

  it('holds a Pokémon from its SC_FAINT until it comes in again', () => {
    if (out?.kind !== 'switchIn' || back?.kind !== 'switchIn') throw new Error('no switch')
    if (dugtrio === undefined || skarmory === undefined) throw new Error('no Pokémon')
    const state = battleState(script, NUMBERS.battle)
    expect(state.fallen(dugtrio)).toBe(false)
    state.sent([{ command: 'SC_OP_ZERO_HP', args: [40] }])
    expect(state.fallen(dugtrio)).toBe(false)
    state.sent([{ command: 'SC_FAINT', args: [40] }])
    expect(state.fallen(dugtrio)).toBe(true)
    state.sendIn(out)
    expect([state.fallen(dugtrio), state.fallen(skarmory)]).toEqual([true, false])
    state.sendIn(back)
    expect(state.fallen(dugtrio)).toBe(false)
  })
})
