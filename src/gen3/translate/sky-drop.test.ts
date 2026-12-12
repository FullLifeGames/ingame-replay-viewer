// Sky Drop lifts its target (#146): its charge hides the user and the target, and its hit's
// animation shows both (SkyDropUnleash, with Bounce's landing sprite for the user). A hit turn
// without a hit shows both in move end. A user that faints in the sky drops its target after the
// faint's line (`tryconfusionafterskydrop` in BattleScript_FaintBattler). The engine tests of
// rom/gen3/test/replay_hidden.c pin what the game does. Every public log with a Sky Drop is a
// double: Dugtrio and Skarmory stand near, Tyranitar and Zapdos far.
import { describe, expect, it } from 'vitest'

import type { Instruction } from '../stream/instructions'
import { moveOf } from '../tables/lookup'
import { DOUBLES_NEXT } from '../../script/testing'
import { doublesSceneOf, translatedDouble } from '../testing'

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

// The simulator ends a Sky Drop with `[interrupt]` when its user faints in the sky or its hit turn
// fails; the faint and the move end have shown the target by then, so the end shows nothing more.
describe("an interrupted Sky Drop's end after its user's faint or a failed hit", () => {
  it('shows the target once, after the faint', () => {
    const scene = doublesSceneOf(
      ...CHARGE,
      '|-damage|p2b: Zapdos|0 fnt|[from] brn',
      '|faint|p2b: Zapdos',
      '|-end|p1a: Dugtrio|Sky Drop|[interrupt]',
    )
    expect(scene.slice(-2)).toEqual(['The opposing Zapdos fainted!', SHOW_DUGTRIO])
    expect(shows(scene)).toHaveLength(1)
  })

  it('shows the user and then its target once, after the result line', () => {
    const scene = doublesSceneOf(
      ...CHARGE,
      '|move|p2b: Zapdos|Sky Drop|p1a: Dugtrio|[miss]',
      '|-miss|p2b: Zapdos|p1a: Dugtrio',
      '|-end|p1a: Dugtrio|Sky Drop|[interrupt]',
    )
    expect(scene.slice(-3)).toEqual(['Dugtrio avoided the attack!', SHOW_ZAPDOS, SHOW_DUGTRIO])
    expect(shows(scene)).toHaveLength(2)
  })
})

// Gravity grounds every Pokémon in the air (BattleScript_MoveEffectGravity): each gets
// STRINGID_GRAVITYGROUNDING, then move end shows it (`MoveEndTargetVisible`). The simulator ends
// the lift of a Sky Drop's target with `[interrupt]` and then names its user; the stream keeps the
// log's order.
const GRAVITY = ['|move|p1b: Skarmory|Gravity|p1b: Skarmory', '|-fieldstart|move: Gravity']

/** The scene of `lines` in the double, with the fallbacks of its lines after the leads. */
const withFallbacks = (...lines: string[]) => ({
  steps: doublesSceneOf(...lines),
  fallbacks: translatedDouble(...lines).fallbacks.filter(({ line }) => line >= DOUBLES_NEXT),
})

describe('Gravity', () => {
  it('grounds a Sky Drop lift: the target, then the user, each with its line and its show', () => {
    const { steps, fallbacks } = withFallbacks(
      ...CHARGE,
      ...GRAVITY,
      '|-end|p1a: Dugtrio|Sky Drop|[interrupt]',
      '|-activate|p2b: Zapdos|move: Gravity',
    )
    expect(steps.slice(-5)).toEqual([
      'Gravity intensified!',
      'Dugtrio fell from the sky due to the gravity!',
      SHOW_DUGTRIO,
      'The opposing Zapdos fell from the sky due to the gravity!',
      SHOW_ZAPDOS,
    ])
    expect(shows(steps)).toHaveLength(2)
    expect(fallbacks).toEqual([])
  })

  it.each(['Fly', 'Bounce'])('grounds a %s user with its line and its show', (move) => {
    const { steps, fallbacks } = withFallbacks(
      `|move|p2b: Zapdos|${move}||[still]`,
      `|-prepare|p2b: Zapdos|${move}`,
      ...GRAVITY,
      '|-activate|p2b: Zapdos|move: Gravity',
    )
    expect(steps.slice(-3)).toEqual([
      'Gravity intensified!',
      'The opposing Zapdos fell from the sky due to the gravity!',
      SHOW_ZAPDOS,
    ])
    expect(shows(steps)).toHaveLength(1)
    expect(fallbacks).toEqual([])
  })

  it('grounds a Pokémon that Magnet Rise holds up with its line alone', () => {
    const { steps, fallbacks } = withFallbacks(
      '|move|p2b: Zapdos|Magnet Rise|p2b: Zapdos',
      '|-start|p2b: Zapdos|Magnet Rise',
      ...GRAVITY,
      '|-activate|p2b: Zapdos|move: Gravity',
    )
    expect(steps.at(-1)).toBe('The opposing Zapdos fell from the sky due to the gravity!')
    expect(shows(steps)).toEqual([])
    // Magnet Rise's own start says our words; Gravity's lines, from the third on, say the game's.
    expect(fallbacks.filter(({ line }) => line >= DOUBLES_NEXT + 2)).toEqual([])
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
