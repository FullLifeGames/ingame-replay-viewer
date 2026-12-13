import { describe, expect, it } from 'vitest'

import { NO_BATTLE, receive } from '../live/battle'
import { member, requestLine } from '../live/testing'
import { firstPresses } from './live-first'

const shown = (id: string, target: string, disabled = false) => ({
  ...{ move: id, id, pp: 8, maxpp: 8, target, disabled },
})
const HELP = shown('helpinghand', 'adjacentAlly')
const ATTACK = shown('dragonclaw', 'normal')
const QUAKE = shown('earthquake', 'allAdjacent')
const names = ['Garchomp', 'Zapdos', 'Heatran', 'Latias']
const team = (down: string[] = []) =>
  names.map((name, at) =>
    member(name, { active: at < 2, ...(down.includes(name) ? { condition: '0 fnt' } : {}) }),
  )

/** The request of a double's turn, the left Pokémon's moves and the right one's. */
function turn(left: object[], right: object[], down: string[] = []) {
  const fields = { active: [{ moves: left }, { moves: right }] }
  return receive(NO_BATTLE, requestLine(fields, team(down))).request
}

// Scene: the Showdown tab answered turn 1 first and the page closes the game's first menu by
// keys. A move that only the ally can take offers that plate alone, which HOME and A press, but the
// first move that is not ally-only goes first (#199, the review's F1).
describe('the presses of a double’s first close', () => {
  it('takes the first move when no move is ally-only', () => {
    expect(firstPresses(turn([ATTACK, HELP], [QUAKE, HELP]))).toEqual([0, 0])
  })

  it('takes the first move that does not aim at the ally alone', () => {
    expect(firstPresses(turn([HELP, ATTACK], [HELP, HELP, QUAKE]))).toEqual([1, 2])
  })

  it('skips a disabled move as well', () => {
    expect(firstPresses(turn([shown('surf', 'allAdjacent', true), ATTACK], [QUAKE]))).toEqual([
      1, 0,
    ])
  })

  it('presses the first move when all four moves aim at the ally alone, whose plate is the only one on offer', () => {
    const four = [HELP, HELP, HELP, HELP]
    expect(firstPresses(turn(four, four))).toEqual([0, 0])
  })

  // Scene: a fainted place gives no menu of its own, so the chain presses for the other alone.
  it('gives a fainted place no presses', () => {
    expect(firstPresses(turn([ATTACK], [QUAKE], ['Garchomp']))).toEqual([0])
    expect(firstPresses(turn([ATTACK], [QUAKE], ['Zapdos']))).toEqual([0])
  })

  it('keeps today’s two presses where no move request is known', () => {
    const both = [0, 0]
    expect(firstPresses(undefined)).toEqual(both)
    const forced = receive(NO_BATTLE, requestLine({ forceSwitch: [true, true] }, team())).request
    expect(firstPresses(forced)).toEqual(both)
  })
})
