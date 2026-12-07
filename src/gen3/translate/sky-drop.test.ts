// Sky Drop lifts its target (#146): its charge hides the user and the target, and its hit's
// animation shows both (SkyDropUnleash, with Bounce's landing sprite for the user). A hit turn
// without a hit shows both in move end. A user that faints in the sky drops its target after the
// faint's line (`tryconfusionafterskydrop` in BattleScript_FaintBattler). The engine tests of
// rom/gen3/test/replay_hidden.c pin what the game does. Every public log with a Sky Drop is a
// double: Dugtrio and Skarmory stand near, Tyranitar and Zapdos far.
import { describe, expect, it } from 'vitest'

import type { Instruction } from '../stream/instructions'
import { moveOf } from '../tables/lookup'
import { doublesSceneOf } from '../testing'

const CHARGE = [
  '|move|p2b: Zapdos|Sky Drop|p1a: Dugtrio|[still]',
  '|-prepare|p2b: Zapdos|Sky Drop|p1a: Dugtrio',
]
const HIT = '|move|p2b: Zapdos|Sky Drop|p1a: Dugtrio'

const SHOW_ZAPDOS = { op: 'showMon', side: 'farRight' }
const SHOW_DUGTRIO = { op: 'showMon', side: 'near' }

const isOp = (op: Instruction['op']) => (step: unknown) =>
  typeof step === 'object' && (step as Instruction).op === op

const shows = (scene: readonly unknown[]) => scene.filter(isOp('showMon'))

/** The scene from the hit's MOVE, the last one, on. */
const fromHit = (scene: readonly unknown[]) => scene.slice(scene.findLastIndex(isOp('move')))

describe("Sky Drop's charge", () => {
  it("hides its target with its user: neither shows before the hit, nor at the target's turn", () => {
    const scene = doublesSceneOf(...CHARGE, '|cant|p1a: Dugtrio|Sky Drop', '|turn|2')
    expect(scene).toContainEqual({
      op: 'move',
      user: 'farRight',
      target: 'near',
      move: moveOf('Sky Drop').number,
      animTurn: 0,
    })
    expect(shows(scene)).toEqual([])
  })
})

describe("Sky Drop's hit", () => {
  it('shows its target and its user by its animation, with no SHOW_MON', () => {
    const scene = doublesSceneOf(
      ...CHARGE,
      HIT,
      '|-damage|p1a: Dugtrio|60/100',
      '|-end|p1a: Dugtrio|Sky Drop',
      '|-damage|p2b: Zapdos|90/100|[from] item: Life Orb',
    )
    expect(fromHit(scene)[0]).toMatchObject({
      op: 'move',
      user: 'farRight',
      target: 'near',
      animTurn: 1,
    })
    expect(shows(scene)).toEqual([])
  })

  it('leaves nobody hidden after it knocks the target out', () => {
    const scene = doublesSceneOf(
      ...CHARGE,
      HIT,
      '|-damage|p1a: Dugtrio|0 fnt',
      '|faint|p1a: Dugtrio',
      '|move|p2b: Zapdos|Tailwind|p2b: Zapdos',
    )
    expect(shows(scene)).toEqual([])
  })
})

describe('a hit turn of Sky Drop that hits nothing', () => {
  it('shows the user and then its target after the result line', () => {
    const scene = doublesSceneOf(
      ...CHARGE,
      '|move|p2b: Zapdos|Sky Drop|p1a: Dugtrio|[miss]',
      '|-miss|p2b: Zapdos|p1a: Dugtrio',
    )
    expect(scene.slice(-3)).toEqual(['Dugtrio avoided the attack!', SHOW_ZAPDOS, SHOW_DUGTRIO])
  })
})

describe('a Sky Drop user that faints in the sky', () => {
  it("drops its target, which shows after the faint's line", () => {
    const scene = doublesSceneOf(
      ...CHARGE,
      '|-damage|p2b: Zapdos|0 fnt|[from] brn',
      '|faint|p2b: Zapdos',
      '|-end|p1a: Dugtrio|Sky Drop|[interrupt]',
    )
    expect(scene.slice(-2)).toEqual(['The opposing Zapdos fainted!', SHOW_DUGTRIO])
    expect(shows(scene)).toHaveLength(1)
  })
})

// The game keeps the target in the sky for good here (`CancelMultiTurnMoves` keeps
// STATE_SKY_DROP_TARGET); the log goes on with it, so the stream shows it after its user.
describe('a hit turn of Sky Drop that a full paralysis stops', () => {
  it('shows the user and then its target after the line', () => {
    const scene = doublesSceneOf(...CHARGE, '|cant|p2b: Zapdos|par')
    expect(scene.slice(-2)).toEqual([SHOW_ZAPDOS, SHOW_DUGTRIO])
    expect(shows(scene)).toHaveLength(2)
  })
})

// The game cannot reach this: a lifted Pokémon plays no move. A missing show would leave it hidden
// for the rest of the battle, so its MOVE shows it first.
describe('a lifted target that plays a move', () => {
  it('shows before that MOVE, and its user stays hidden', () => {
    const scene = doublesSceneOf(...CHARGE, '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar')
    expect(scene.slice(-3)).toEqual([
      'Dugtrio used Earthquake!',
      SHOW_DUGTRIO,
      expect.objectContaining({ op: 'move', user: 'near' }),
    ])
    expect(shows(scene)).toEqual([SHOW_DUGTRIO])
  })
})
