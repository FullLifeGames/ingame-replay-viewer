// The dry spec of the module's runs of the gimmicks (#252): the whole runs of scripts/wasm-live.ts
// for National Dex, singles and doubles, and for a Gen 8 Dynamax, without the module. It pins what
// each seed holds; the parties and the positions are compared at each menu by the run's own checks.
import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { dryRun } from './wasm-live-dry.ts'
import { GimmickBook } from './wasm-live-gimmicks.ts'
import { checkScenes, report } from './wasm-live-report.ts'
import { setupOf } from './wasm-live-revival.ts'
import { LIVE_SEEDS } from './wasm-live-seeds.ts'

const LIMIT = { timeout: 60_000 }

describe('whole battles with every gimmick played by keys (#252)', () => {
  it.each([
    { name: 'natdex-near', winner: 'p1', turns: 20, menus: 23 },
    { name: 'natdex-far', winner: 'p2', turns: 24, menus: 30 },
    { name: 'natdex-doubles-near', winner: 'p1', turns: 9, menus: 23 },
    { name: 'natdex-doubles-far', winner: 'p2', turns: 11, menus: 27 },
    { name: 'dynamax', winner: 'p1', turns: 10, menus: 11 },
  ] as const)('$name holds each scene and $winner wins', LIMIT, ({ name, ...wanted }) => {
    const { result } = dryRun(LIVE_SEEDS[name], undefined, setupOf(name))
    expect(() => {
      checkScenes(name, result.scenes)
    }).not.toThrow()
    const { winner, turns, menus, parties } = result
    expect({ winner, turns, menus }).toEqual(wanted)
    expect(parties.menus).toBe(menus)
    expect(report(result).join('\n')).toContain('each scene’s first turn:')
  })

  it.each([
    ['natdex-near', { mega: 2, ultra: 8, zOut: 4, zAttack: 5 }],
    ['natdex-far', { mega: 6, ultra: 4, zOut: 1, zStatus: 2 }],
    ['natdex-doubles-near', { mega: 1, ultra: 3, zOut: 2, zAttack: 2, tera: 1, bothPlaces: 1 }],
    ['natdex-doubles-far', { mega: 1, ultra: 3, zOut: 3, zStatus: 4, tera: 1, bothPlaces: 1 }],
    ['dynamax', { dynamax: 1, secondTurn: 2, thirdTurn: 3, gmaxMove: 1 }],
  ] as const)('%s gives the first turn of each scene', LIMIT, (name, when) => {
    expect(dryRun(LIVE_SEEDS[name], undefined, setupOf(name)).result.when).toEqual(when)
  })
})

describe('the scenes of a choice with a gimmick (#252)', () => {
  const active = {
    moves: [{ id: 'earthquake' }, { id: 'moonlight' }],
    maxMoves: [{ id: 'gmaxwildfire' }, { id: 'maxguard' }],
  }
  const request = (...places: object[]) =>
    ({ requestType: 'move', active: places }) as unknown as Protocol.Request
  const book = () =>
    new GimmickBook({
      scenes: [
        ...(['mega', 'zAttack', 'zStatus', 'tera', 'bothPlaces'] as const),
        ...(['dynamax', 'secondTurn', 'thirdTurn', 'gmaxMove'] as const),
      ],
    })
  const counted = (scenes: GimmickBook['scenes']) =>
    Object.entries(scenes).flatMap(([scene, count]) => (count ? [scene] : []))

  it('tells a Z-Move of an attack from one behind a status move', () => {
    const [attack, status] = [book(), book()]
    attack.took('move 1 zmove|3', request({ moves: active.moves }), 2)
    status.took('move 2 zmove', request({ moves: active.moves }), 2)
    expect([counted(attack.scenes), counted(status.scenes)]).toEqual([['zAttack'], ['zStatus']])
  })

  it('counts both places of a double that take a gimmick in one turn', () => {
    const seen = book()
    const both = request({ moves: active.moves }, { moves: active.moves })
    seen.took('move 1 1 mega, move 2 terastallize|4', both, 1)
    expect(counted(seen.scenes)).toEqual(['mega', 'tera', 'bothPlaces'])
  })

  // Scene: the Dynamax's turn says `max`; the two after it say nothing, and the request lists Max
  // Moves without the offer. A G-Max Move counts on any of them.
  it('counts the turns of a Dynamax and its G-Max Move', () => {
    const seen = book()
    seen.took('move 2 max', request({ ...active, canDynamax: true }), 1)
    expect(counted(seen.scenes)).toEqual(['dynamax'])
    seen.took('move 2', request(active), 2)
    seen.took('move 1', request(active), 3)
    expect(counted(seen.scenes)).toEqual(['dynamax', 'secondTurn', 'thirdTurn', 'gmaxMove'])
    expect(seen.when).toEqual({ dynamax: 1, secondTurn: 2, thirdTurn: 3, gmaxMove: 3 })
  })

  it('counts nothing for a switch, and no scene that the run does not name', () => {
    const seen = new GimmickBook({ scenes: ['mega'] })
    seen.took('switch 3', request(active), 1)
    seen.took('move 1 ultra', request(active), 1)
    expect(seen.scenes).toEqual({ mega: 0 })
    expect(seen.wants('mega')).toBe(true)
    expect(seen.wants('ultra')).toBe(false)
  })
})
