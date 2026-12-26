// The dry spec of the module's live doubles (#251): the whole runs of scripts/wasm-live.ts for
// `doubles-near`, `doubles-far` and `vgc` without the module. It pins what each seed holds; the
// parties and the battlers are compared at each menu by the run's own checks.
import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import type { Instruction } from '../src/gen3/stream/instructions'
import { speciesOf } from '../src/gen3/tables/lookup'
import { decodeText, encodeText } from '../src/gen3/text/charset'
import { BAG_LINE } from '../src/web/live/emerald-words'
import { SAID } from '../src/web/practice/live-said'
import { gameShows } from './wasm-live-double-picks.ts'
import { DOUBLES, VGC } from './wasm-live-double-setups.ts'
import { scenesOf } from './wasm-live-doubles.ts'
import { DryGame, dryRun } from './wasm-live-dry.ts'
import { checkScenes, report } from './wasm-live-report.ts'
import { setupOf } from './wasm-live-revival.ts'
import { LIVE_SEEDS } from './wasm-live-seeds.ts'

const LIMIT = { timeout: 60_000 }

const run = (name: 'doubles-near' | 'doubles-far' | 'vgc') =>
  dryRun(LIVE_SEEDS[name], undefined, setupOf(name))

/** As the game's charset reads it. */
const read = (line: string) => decodeText(encodeText(line))

describe('whole doubles played by keys (#251)', () => {
  it.each([
    { name: 'doubles-near', winner: 'p1', turns: 21, menus: 52, compared: 12 },
    { name: 'doubles-far', winner: 'p2', turns: 17, menus: 41, compared: 12 },
    // Four of six near, and the foe's six, of which two stayed at home.
    { name: 'vgc', winner: 'p1', turns: 11, menus: 26, compared: 10 },
  ] as const)('$name holds each scene and $winner wins', LIMIT, (seed) => {
    const { result, printed } = run(seed.name)
    expect(() => {
      checkScenes(seed.name, result.scenes)
    }).not.toThrow()
    const { winner, turns, menus, parties } = result
    expect({ winner, turns, menus }).toEqual({
      winner: seed.winner,
      turns: seed.turns,
      menus: seed.menus,
    })
    expect(parties.compared).toBe(seed.compared * menus)
    expect(parties.positions).toBeGreaterThan(2 * menus)
    expect(printed).toEqual(expect.arrayContaining([read(BAG_LINE), read(SAID.reasons.disabled)]))
    expect(report(result).join('\n')).toContain('each scene’s first turn:')
  })

  it('names the turn of each scene', LIMIT, () => {
    expect(run('vgc').result.when).toEqual({
      spread: 1,
      foeTarget: 1,
      teraRight: 1,
      forcedOne: 1,
      bag: 2,
      back: 2,
      allyTarget: 2,
      switchLeft: 4,
      switchRight: 4,
      locked: 6,
      forcedTwo: 6,
    })
  })

  it('brings four of six with the first member left at home', () => {
    expect([VGC.preview, VGC.teams.p1[0]?.species]).toEqual(['team 6234', 'Flutter Mane'])
    expect(DOUBLES.format).toBe('gen9doublesou')
  })

  it('fails at the menu where a position holds another Pokémon', LIMIT, () => {
    class Swapped extends DryGame {
      override onField(position: number) {
        return position === 2 ? 5 : super.onField(position)
      }
    }
    expect(() =>
      dryRun(LIVE_SEEDS['doubles-far'], (stream) => new Swapped(stream), DOUBLES),
    ).toThrow(/menu 1: position 2: slot 5 in the game/)
  })

  // Scene: the game has nobody at the far right, where Showdown's request has a Pokémon.
  it('fails at the menu where nobody stands at a position of the request', LIMIT, () => {
    class Empty extends DryGame {
      override onField(position: number) {
        return position === 3 ? undefined : super.onField(position)
      }
    }
    expect(() => dryRun(LIVE_SEEDS['doubles-far'], (stream) => new Empty(stream), DOUBLES)).toThrow(
      /menu 1: position 3: no Pokémon in the game/,
    )
  })

  // The party table of a live battle is fixed before the foe's Urshifu shows its forme; a MON in
  // the part that brings it in holds it, and the run compares its species from then on.
  it('brings the foe’s Urshifu in after the leads, in the forme Team Preview hid', LIMIT, () => {
    const arrived: Extract<Instruction, { op: 'mon' }>[] = []
    class Seen extends DryGame {
      override arrive(instruction: (typeof arrived)[number]) {
        arrived.push(instruction)
        super.arrive(instruction)
      }
    }
    dryRun(LIVE_SEEDS.vgc, (stream) => new Seen(stream), VGC)
    const { number: species } = speciesOf('Urshifu-Rapid-Strike')
    expect(arrived.map(({ slot, mon }) => [slot, mon.species, mon.shiny])).toEqual([
      [2, species, false],
    ])
  })

  // Without the MON the game would keep the preview's base forme.
  it('fails at the menu where the game keeps the base forme', LIMIT, () => {
    class Deaf extends DryGame {
      override arrive() {
        // It misses the MON.
      }
    }
    expect(() => dryRun(LIVE_SEEDS.vgc, (stream) => new Deaf(stream), VGC)).toThrow(
      'far slot 3 (Urshifu-Rapid-Strike): another species in the game',
    )
  })
})

// Scene: both of the player's Pokémon have fainted and one is left. The player presses B in the left
// list, which leaves that place empty, and sends it to the right one (#261).
describe('the last Pokémon goes to the right place (#261)', () => {
  it('doubles-last leaves the left list once and sends the last one in on the right', LIMIT, () => {
    const { result } = dryRun(LIVE_SEEDS['doubles-last'], undefined, setupOf('doubles-last'))
    expect(() => {
      checkScenes('doubles-last', result.scenes)
    }).not.toThrow()
    expect(result.scenes).toEqual({ leftEmpty: 1, lastSent: 1 })
    expect(result.when).toEqual({ leftEmpty: 12, lastSent: 12 })
    const { winner, turns, menus } = result
    expect({ winner, turns, menus }).toEqual({ winner: 'p2', turns: 17, menus: 40 })
  })
})

describe('the scenes of a double’s choice (#251)', () => {
  const active = (...moves: string[]) => ({ moves: moves.map((id) => ({ id })) })
  const turn = {
    requestType: 'move',
    active: [active('earthquake', 'helpinghand'), active('tackle')],
  } as unknown as Protocol.Request
  const forced = (...forceSwitch: boolean[]) =>
    ({ requestType: 'switch', forceSwitch }) as unknown as Protocol.Request

  it('reads the targets, the spread moves, the switches and the right Tera', () => {
    expect(scenesOf('move 1, move 1 1 terastallize|4', turn)).toEqual([
      'spread',
      'foeTarget',
      'teraRight',
    ])
    expect(scenesOf('move 2 -2, switch 4', turn)).toEqual(['allyTarget', 'switchRight'])
    expect(scenesOf('switch 3, pass', turn)).toEqual(['switchLeft'])
  })

  it('tells one forced place from two', () => {
    expect(scenesOf('pass, switch 3', forced(false, true))).toEqual(['forcedOne'])
    expect(scenesOf('switch 3, switch 4', forced(true, true))).toEqual(['forcedTwo'])
    expect(scenesOf('switch 3, pass', forced(true, true))).toEqual([])
  })

  it('knows what the game shows behind each move of the player’s teams', () => {
    const near = [...DOUBLES.teams.p1, ...VGC.teams.p1].flatMap(({ moves }) => moves)
    expect(() => near.map((move) => gameShows(move))).not.toThrow()
    expect(
      ['Fake Out', 'Rock Slide', 'Earthquake', 'Helping Hand', 'Struggle'].map((move) =>
        gameShows(move),
      ),
    ).toEqual(['pick', 'show', 'show', 'none', 'pick'])
  })
})
