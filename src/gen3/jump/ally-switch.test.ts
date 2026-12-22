// The jump past an Ally Switch (#217): the game changes the two allies' places inside the move's
// animation (AnimTask_AllySwitchDataSwap), and with a Pokémon goes all it has at its place. These
// specs name the places themselves, since a comparison of the reader with the reader could not.
import { describe, expect, it } from 'vitest'

import type { BattlerPosition } from '../stream/format'
import type { Instruction, Stream } from '../stream/instructions'
import { DUGTRIO, streamOf } from '../stream/testing'
import { moveOf } from '../tables/lookup'
import { CHARGE_TURN, HIT_TURN } from '../translate/anim-turn'
import { openAt } from './index'
import { readState } from './state'

const move = (
  user: BattlerPosition,
  target: BattlerPosition,
  name: string,
  animTurn = 0,
): Instruction => ({ op: 'move', user, target, move: moveOf(name).number, animTurn })

const allySwitch = (user: BattlerPosition) => move(user, user, 'Ally Switch')

const sendOut = (side: BattlerPosition, slot: number, hp: number): Instruction => ({
  op: 'sendOut',
  side,
  slot,
  hp,
  status: 'none',
})

/** A double with slot 0 at near and slot 1 at nearRight, then one list of ops per turn. */
function double(maxima: readonly [number, number], ...turns: Instruction[][]): Stream {
  const mons = (near: number, right: number) =>
    [near, right].map((maxHp) => ({ ...DUGTRIO, maxHp }))
  const party = (near: number, right: number) =>
    [...mons(near, right), null, null, null, null] as Stream['parties']['near']
  return {
    ...streamOf([
      { op: 'intro' },
      sendOut('farRight', 1, 100),
      sendOut('far', 0, 100),
      sendOut('nearRight', 1, maxima[1]),
      sendOut('near', 0, maxima[0]),
      ...turns.flatMap((ops, at) => [{ op: 'turn', number: at + 1 } as const, ...ops]),
      { op: 'turn', number: turns.length + 1 },
      { op: 'end', outcome: 'tie' },
    ]),
    battleType: 'double',
    parties: { near: party(...maxima), far: party(100, 100) },
  }
}

/** The near places once a jump to `turn` has played its catch-up. */
function jumpedTo(stream: Stream, turn: number) {
  const { stream: jump, opening } = openAt(stream, turn)
  return readState(jump, opening + 1).places
}

describe('a jump past an Ally Switch', () => {
  it.each([
    ['real HP', [301, 271], 200, 100],
    ['percentages', [100, 100], 66, 37],
  ] as const)(
    'puts both allies and their HP where they stand, on %s',
    (_, maxima, first, second) => {
      const stream = double(
        maxima,
        [allySwitch('near')],
        [
          { op: 'hp', side: 'nearRight', hp: first },
          { op: 'hp', side: 'near', hp: second },
        ],
      )
      const [mine, other] = maxima
      expect(jumpedTo(stream, 2)).toMatchObject({
        near: { slot: 1, hp: other, maxHp: other },
        nearRight: { slot: 0, hp: mine, maxHp: mine },
      })
      expect(jumpedTo(stream, 3)).toMatchObject({
        near: { slot: 1, hp: second, maxHp: other },
        nearRight: { slot: 0, hp: first, maxHp: mine },
      })
    },
  )

  it('takes the stat stages and the Substitute along', () => {
    const stream = double(
      [100, 100],
      [
        { op: 'stat', side: 'near', stat: 'atk', stages: 2, arrows: 'none' },
        move('near', 'near', 'Substitute'),
        { op: 'volatile', side: 'near', volatile: 'substitute', on: true },
        allySwitch('nearRight'),
      ],
    )
    expect(jumpedTo(stream, 2)).toMatchObject({
      near: { slot: 1, stages: {}, doll: false, substitute: false },
      nearRight: { slot: 0, stages: { atk: 2 }, doll: true, substitute: true },
    })
  })

  it('keeps a hidden ally hidden at its new place', () => {
    const stream = double(
      [100, 100],
      [move('nearRight', 'far', 'Dig', CHARGE_TURN), allySwitch('near')],
    )
    const places = jumpedTo(stream, 2)
    expect(places.near?.hidden).toMatchObject({ user: 'near', target: 'far' })
    expect(places.nearRight?.hidden).toBeUndefined()
  })

  it("follows a lifted target's new place until Sky Drop's hit", () => {
    const drop = (at: BattlerPosition, animTurn: number) =>
      move('farRight', at, 'Sky Drop', animTurn)
    const stream = double(
      [100, 100],
      [drop('near', CHARGE_TURN), allySwitch('nearRight')],
      [drop('nearRight', HIT_TURN)],
    )
    const lifted = jumpedTo(stream, 2)
    expect(lifted.farRight?.hidden).toMatchObject({ user: 'farRight', target: 'nearRight' })
    expect(lifted.nearRight?.hidden).toMatchObject({ user: 'farRight', target: 'nearRight' })
    expect(lifted.near?.hidden).toBeUndefined()
    const dropped = jumpedTo(stream, 3)
    expect([dropped.farRight?.hidden, dropped.nearRight?.hidden]).toEqual([undefined, undefined])
  })
})
