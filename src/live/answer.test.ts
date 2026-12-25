import { describe, expect, it } from 'vitest'

import { answerTo } from './answer'
import type { PlayerPick } from './answer'
import { NO_BATTLE, receive } from './battle'
import { KNOWN, member, requestLine, TEAM } from './testing'

const move = (slot: number): PlayerPick => ({ kind: 'move', slot })
const change = (slot: number): PlayerPick => ({ kind: 'switch', slot })
const lead = (slot: number): PlayerPick => ({ kind: 'lead', slot })

/** The answer to a request, which reaches it as the server's line. */
function answer(fields: object, pick: PlayerPick, team: readonly object[] = TEAM) {
  const { request } = receive(NO_BATTLE, requestLine(fields, team))
  if (request === undefined) throw new Error('no request is open')
  return answerTo(request, pick)
}

const MOVES = [
  { move: 'Outrage', id: 'outrage', pp: 24, maxpp: 24, target: 'randomNormal', disabled: false },
  { move: 'Surf', id: 'surf', pp: 0, maxpp: 24, target: 'allAdjacent', disabled: true },
  { move: 'Hidden Power Ice', id: 'hiddenpower', pp: 24, maxpp: 24, target: 'normal' },
  { move: 'Splash', id: 'splash', pp: 64, maxpp: 64, target: 'self', disabled: false },
]
const TURN = { active: [{ moves: MOVES }] }
const LOCKED = { active: [{ moves: [{ move: 'Outrage', id: 'outrage' }], trapped: true }] }
const FORCED = { forceSwitch: [true] }
const PREVIEW = { teamPreview: true }

describe('the answer to a request', () => {
  it.each([
    ['a move', TURN, move(0), 'move 1|7'],
    ['Hidden Power, by its place', TURN, move(2), 'move 3|7'],
    ['a switch', TURN, change(2), 'switch 3|7'],
    [
      'a switch of one that may be trapped',
      { active: [{ moves: MOVES, maybeTrapped: true }] },
      change(2),
      'switch 3|7',
    ],
    ['the move it is locked in', LOCKED, move(0), 'move 1|7'],
    ['a forced switch', FORCED, change(2), 'switch 3|7'],
    ['Team Preview', PREVIEW, lead(2), 'team 3|7'],
  ])('is %s, with the request’s ID', (_, fields, pick, choice) => {
    expect(answer(fields, pick)).toEqual({ choice })
  })
})

describe('a Tera pick', () => {
  const TERA = { ...TURN, active: [{ moves: MOVES, canTerastallize: 'Water' }] }
  const tera: PlayerPick = { kind: 'move', slot: 3, gimmick: 'terastallize' }

  it('gives `move 4 terastallize|7` when the request offers Tera', () => {
    expect(answer(TERA, tera)).toEqual({ choice: 'move 4 terastallize|7' })
  })

  it('is refused by `gimmick` when the request offers none', () => {
    expect(answer(TURN, tera)).toEqual({ reason: 'gimmick' })
  })
})

describe('the reason for no answer', () => {
  it.each([
    ['disabled', 'a disabled move', TURN, move(1)],
    ['absent', 'a move past the list', TURN, move(4)],
    ['locked', 'another move than the one it is locked in', LOCKED, move(1)],
    ['trapped', 'a switch of a trapped Pokémon', LOCKED, change(2)],
    ['active', 'a switch to the one in place', TURN, change(0)],
    ['fainted', 'a switch to a fainted one', TURN, change(1)],
    ['absent', 'a switch past the team', TURN, change(3)],
    ['other', 'a lead during a turn', TURN, lead(1)],
    ['active', 'a forced switch to the one in place', FORCED, change(0)],
    ['fainted', 'a forced switch to a fainted one', FORCED, change(1)],
    ['absent', 'a forced switch past the team', FORCED, change(3)],
    ['other', 'a move at a forced switch', FORCED, move(0)],
    ['absent', 'a lead past the team', PREVIEW, lead(3)],
    ['other', 'a move at Team Preview', PREVIEW, move(0)],
    ['wait', 'anything while the other player decides', { wait: true }, move(0)],
    ['double', 'a move in a double', { active: [{ moves: MOVES }, { moves: MOVES }] }, move(0)],
    ['double', 'a forced switch in a double', { forceSwitch: [true, false] }, change(2)],
  ])('is %s for %s', (reason, _, fields, pick) => {
    expect(answer(fields, pick)).toEqual({ reason })
  })

  it('is absent for a second move of a Pokémon that knows one', () => {
    const team = [member('Ditto', { active: true, moves: KNOWN.slice(0, 1) })]
    expect(answer({ active: [{ moves: MOVES.slice(0, 1) }] }, move(1), team)).toEqual({
      reason: 'absent',
    })
  })
})

// Revival Blessing: Showdown asks for a switch and marks the one that uses it `reviving`.
describe('the pick for a revival', () => {
  const team = [
    member('Pawmot', { active: true, reviving: true }),
    member('Skarmory', { condition: '0 fnt' }),
    member('Zapdos'),
  ]

  it('answers a fainted Pokémon', () => {
    expect(answer(FORCED, change(1), team)).toEqual({ choice: 'switch 2|7' })
  })

  it.each([
    ['one that can battle', 2],
    ['the one in place', 0],
  ])('is able for %s', (_, slot) => {
    expect(answer(FORCED, change(slot), team)).toEqual({ reason: 'able' })
  })

  it('is absent for a slot past the team', () => {
    expect(answer(FORCED, change(3), team)).toEqual({ reason: 'absent' })
  })
})
