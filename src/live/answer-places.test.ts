import { describe, expect, it } from 'vitest'

import { Gen9Game, setOf } from '../gen3/live-sim-testing'
import { answerAll, asksPlace, type PlacePick, placeReason, gimmickTaken } from './answer'
import { NO_BATTLE, receive } from './battle'
import { drawPick } from './draw'
import { KNOWN, member, requestLine } from './testing'

const move = (slot: number, target?: number): PlacePick => ({
  kind: 'move',
  slot,
  ...(target === undefined ? {} : { target }),
})
const tera = (slot: number, target?: number): PlacePick => ({
  ...move(slot, target),
  kind: 'move',
  slot,
  gimmick: 'terastallize',
})
const change = (slot: number): PlacePick => ({ kind: 'switch', slot })
const PASS: PlacePick = { kind: 'pass' }

const shown = (id: string, target: string) => ({ move: id, id, pp: 8, maxpp: 8, target })
const MOVES = [shown('dragonclaw', 'normal'), shown('protect', 'self')]
const BOTH_MOVE = { active: [{ moves: MOVES }, { moves: MOVES }] }

const NAMES = ['Dondozo', 'Tatsugiri', 'Heatran', 'Latias']
/** A party of four with two in place; `marks` adds to the named members. */
const party = (marks: Readonly<Record<string, object>> = {}) =>
  NAMES.map((name, at) => ({
    ...member(name, { active: at < 2, moves: KNOWN }),
    ...marks[name],
  }))
const DOWN = { condition: '0 fnt' }
const COMMANDING = { Tatsugiri: { commanding: true } }

function requestOf(fields: object, team: readonly object[] = party()) {
  const { request } = receive(NO_BATTLE, requestLine(fields, team))
  if (request === undefined) throw new Error('no request is open')
  return request
}

const asked = (fields: object, team?: readonly object[]) =>
  [0, 1].map((place) => asksPlace(requestOf(fields, team), place))

// Scene: Tatsugiri sits in Dondozo's mouth; Showdown lists its moves and takes a pass alone.
describe('a commanding Pokémon', () => {
  const request = requestOf(BOTH_MOVE, party(COMMANDING))

  it('passes, and nobody asks its place', () => {
    expect(answerAll(request, [move(0, 1), PASS])).toEqual({ choice: 'move 1 1, pass|7' })
    expect(asked(BOTH_MOVE, party(COMMANDING))).toEqual([true, false])
  })

  it.each([
    ['a move', move(1)],
    ['a switch', change(2)],
  ])('takes no %s', (_, pick) => {
    expect(answerAll(request, [move(1), pick])).toEqual({ reason: 'other', place: 1 })
  })

  it('is left to pass by a random answer', () => {
    const drawn = drawPick(request, (list) => list[0] as (typeof list)[number])
    expect(drawn?.picks[1]).toEqual(PASS)
  })

  // Showdown's simulator has the word on what it takes.
  it('passes in a battle of the simulator', () => {
    const one = (name: string, ability: string) => ({ ...setOf(name, ['Protect']), ability })
    const p1 = [one('Dondozo', 'Unaware'), one('Tatsugiri', 'Commander')]
    const p2 = [one('Blissey', 'Natural Cure'), one('Mew', 'Synchronize')]
    const game = new Gen9Game({ p1, p2 }, 'gen9doublescustomgame')
    game.choose('team 12', 'team 12')
    const turn = game.live.p1.request
    if (turn === undefined) throw new Error('no turn is asked')
    expect([0, 1].map((place) => asksPlace(turn, place))).toEqual([true, false])
    const answer = answerAll(turn, [move(0), PASS])
    if (!('choice' in answer)) throw new Error(`no answer: ${answer.reason}`)
    expect(game.offer('p1', answer.choice.split('|')[0] ?? '')).toBe(true)
  })
})

// Scene: Tatsugiri fainted and no reserve came in; the request has `null` for its place.
describe('a place with `null` in the request', () => {
  const fields = { active: [{ moves: MOVES }, null] }
  const request = requestOf(fields, party({ Tatsugiri: DOWN }))

  it('passes, and nobody asks it', () => {
    expect(answerAll(request, [move(1), PASS])).toEqual({ choice: 'move 2, pass|7' })
    expect(asked(fields, party({ Tatsugiri: DOWN }))).toEqual([true, false])
    expect(placeReason(request, [move(1), move(0, 1)], 1)).toBe('fainted')
  })
})

describe('a second Terastallization', () => {
  const OFFER = { moves: MOVES, canTerastallize: 'Water' }
  const request = requestOf({ active: [OFFER, OFFER] })

  // Scene: both places offer Tera; Showdown takes one a battle.
  it('is refused at the second place', () => {
    expect(answerAll(request, [tera(1), tera(1)])).toEqual({ reason: 'gimmick', place: 1 })
    expect(answerAll(request, [move(1), tera(1)])).toEqual({
      choice: 'move 2, move 2 terastallize|7',
    })
  })

  it('is told by the picks before the place', () => {
    expect([0, 1].map((place) => gimmickTaken([tera(1)], place, 'terastallize'))).toEqual([
      false,
      true,
    ])
    expect(gimmickTaken([move(1), change(2)], 2, 'terastallize')).toBe(false)
  })
})

describe('the reason of one place, beside the picks before it', () => {
  const request = requestOf(BOTH_MOVE)

  it('leaves the places after it alone', () => {
    expect(placeReason(request, [move(0, 1)], 0)).toBeUndefined()
    expect(placeReason(request, [move(0, 1)], 1)).toBe('none')
  })

  it('says twice for the Pokémon the other place took', () => {
    expect(placeReason(request, [change(2), change(2)], 0)).toBeUndefined()
    expect(placeReason(request, [change(2), change(2)], 1)).toBe('twice')
  })
})

describe('which places a request asks', () => {
  const BOTH = { forceSwitch: [true, true] }

  it.each([
    ['both that stand', [true, true], BOTH_MOVE, party()],
    ['not the fainted one', [false, true], BOTH_MOVE, party({ Dondozo: DOWN })],
    ['the forced one alone', [false, true], { forceSwitch: [false, true] }, party()],
    ['both of two faints', [true, true], BOTH, party({ Dondozo: DOWN, Tatsugiri: DOWN })],
    [
      'the left alone for one reserve',
      [true, false],
      BOTH,
      party({ Dondozo: DOWN, Tatsugiri: DOWN, Latias: DOWN }),
    ],
    [
      'none without a reserve',
      [false, false],
      BOTH,
      party({ Dondozo: DOWN, Tatsugiri: DOWN, Heatran: DOWN, Latias: DOWN }),
    ],
    [
      'the one that revives, with no reserve left',
      [false, true],
      { forceSwitch: [false, true] },
      party({ Tatsugiri: { reviving: true }, Heatran: DOWN, Latias: DOWN }),
    ],
    ['nobody while the other player decides', [false, false], { wait: true }, party()],
    ['one pick at Team Preview', [true, false], { teamPreview: true }, party()],
  ])('is %s', (_, places, fields, team) => {
    expect(asked(fields, team)).toEqual(places)
  })
})
