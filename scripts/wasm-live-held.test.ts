// The held moments of the module's live run (#265): the watch that keeps the other side's pick back
// until the game has played everything, and the whole runs `held`, `held-doubles` and `late-held`
// without the module.
import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import type { Instruction } from '../src/gen3/stream/instructions'
import { DryGame, dryRun } from './wasm-live-dry.ts'
import { HELD_FRAMES, HeldWatch, momentOf, type Waiting } from './wasm-live-held.ts'
import { checkScenes, report } from './wasm-live-report.ts'
import { setupOf } from './wasm-live-revival.ts'
import { LIVE_SEEDS } from './wasm-live-seeds.ts'
import type { FrameView } from './wasm-run-hook.ts'

const LIMIT = { timeout: 120_000 }

/** A request for a switch with these places forced, and a team in these conditions. */
const asked = (
  forceSwitch: boolean[],
  conditions: string[],
  reviving = false,
): Protocol.SwitchRequest =>
  ({
    requestType: 'switch',
    forceSwitch,
    side: { pokemon: conditions.map((condition) => ({ condition, reviving })) },
  }) as unknown as Protocol.SwitchRequest

const KO = asked([true], ['0 fnt', '100/100'])
const PART_END = { op: 'partEnd' } as Instruction
const FAINT = { op: 'faint', side: 'far' } as Instruction

const view = (frame: number, done: number, state = 'idle', menu = 1) =>
  ({ frame, mirror: { menu, state }, progress: { done } }) as unknown as FrameView

const battle = (lines: Instruction[], waiting = KO): Waiting => ({
  waiting,
  turn: 4,
  instructions: () => lines,
})

const watch = () => new HeldWatch(['ko'], false)

describe('what the other side picks alone for (#265)', () => {
  it('tells a KO, two KOs, a pivot and a revival apart', () => {
    expect(momentOf(KO)).toBe('ko')
    expect(momentOf(asked([true, true], ['0 fnt', '0 fnt', '9/9']))).toBe('twoKos')
    expect(momentOf(asked([false, true], ['9/9', '0 fnt', '9/9']))).toBe('ko')
    expect(momentOf(asked([true], ['50/100', '9/9']))).toBe('pivot')
    expect(momentOf(asked([true], ['50/100', '0 fnt'], true))).toBe('revival')
  })
})

describe('the watch at a held moment (#265)', () => {
  it('lets the other side pick HELD_FRAMES after the game played everything', () => {
    const held = watch()
    const lines = battle([FAINT, PART_END])
    expect(held.look(view(10, 1), lines, 2)).toBeUndefined()
    expect(held.look(view(20, 2), lines, 2)).toBeUndefined()
    expect(held.look(view(19 + HELD_FRAMES, 2), lines, 2)).toBeUndefined()
    expect(held.look(view(20 + HELD_FRAMES, 2), lines, 2)).toEqual({ turn: 4, moment: 'ko' })
    expect(held.scenes).toEqual({ ko: 1 })
  })

  it('fails when an op plays or a menu opens meanwhile', () => {
    const lines = battle([FAINT, PART_END])
    const [played, opened] = [watch(), watch()]
    played.look(view(1, 2), lines, 1)
    opened.look(view(1, 2), lines, 1)
    expect(() => played.look(view(2, 3), lines, 1)).toThrow('an op played')
    expect(() => opened.look(view(2, 2, 'open', 2), lines, 1)).toThrow('a menu opened')
  })

  it('fails without a PART_END, and without the faints the request says', () => {
    expect(() => watch().look(view(1, 1), battle([FAINT]), 1)).toThrow('no part')
    expect(() => watch().look(view(1, 1), battle([PART_END]), 1)).toThrow('0 of the foe’s places')
    const refilled = { op: 'switchIn', side: 'far' } as Instruction
    expect(() => watch().look(view(1, 3), battle([FAINT, refilled, PART_END]), 1)).toThrow(
      '0 of the foe’s places',
    )
  })
})

const run = (name: 'held' | 'held-doubles' | 'late-held', gameOf?: (s: Uint8Array) => DryGame) =>
  dryRun(LIVE_SEEDS[name], gameOf, setupOf(name))

describe('whole battles that hold the other side’s pick (#265)', () => {
  it.each([
    { name: 'held', winner: 'p2', scenes: { ko: 2, pivot: 1 }, first: 'ko at turn 4' },
    {
      name: 'held-doubles',
      winner: 'p1',
      scenes: { oneKo: 1, twoKos: 1 },
      first: 'oneKo at turn 1',
    },
    {
      name: 'late-held',
      winner: 'p2',
      scenes: { startKo: 1, ko: 2, pivot: 1 },
      first: 'ko at turn 4',
    },
  ] as const)('$name stands at each moment, and plays to the end', LIMIT, (seed) => {
    const { result } = run(seed.name)
    expect(() => {
      checkScenes(seed.name, result.scenes)
    }).not.toThrow()
    expect({ winner: result.winner, scenes: result.scenes }).toEqual({
      winner: seed.winner,
      scenes: seed.scenes,
    })
    expect(report(result).join('\n')).toContain(`held moments: ${seed.first}`)
  })

  it('fails a battle that never stood at a moment the run needs', LIMIT, () => {
    const { result } = dryRun(LIVE_SEEDS.held, undefined, { ...setupOf('held'), held: ['twoKos'] })
    expect(() => {
      checkScenes('held', result.scenes)
    }).toThrow('the battle held no twoKos')
  })

  it('fails where the game keeps a Pokémon at the fallen one’s place', LIMIT, () => {
    class Stays extends DryGame {
      override onField(position: number) {
        return super.onField(position) ?? (position === 1 ? 0 : undefined)
      }
    }
    expect(() => run('held', (stream) => new Stays(stream))).toThrow(/held-1-ko: position 1/)
  })

  it('holds no pick back in the other runs', LIMIT, () => {
    expect(dryRun(LIVE_SEEDS.near).result.stood).toBeUndefined()
  })
})
