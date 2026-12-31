// The rule of the Choice lock in Black 2's menu (#241), on requests written by hand. Every number of
// the game is invented.
import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { gen5Move } from './backend/names'
import { REPLAY_NUMBERS as NUMBERS } from './backend/replay.fixtures'
import { choiceLocks, type LockFront } from './live-locks'

const MOVES = ['surf', 'psychic', 'splash', 'hiddenpowerfire']

/** A request for a move whose Pokémon holds `item`, the moves of `open` free and the rest
 * disabled. */
function request(open: readonly string[], item = 'choicescarf', fainted = false) {
  const moves = MOVES.map((id) => ({ move: id, id, pp: 8, maxpp: 8, disabled: !open.includes(id) }))
  const pokemon = [{ ident: 'p1: Mew', item, moves: MOVES, fainted }]
  const asked = { requestType: 'move', active: [{ moves }], side: { pokemon }, rqid: 3 }
  return asked as unknown as Protocol.Request
}

const only = (id: string, rest: object = {}, item = '') =>
  ({
    requestType: 'move',
    active: [{ moves: [{ move: id, id, ...rest }] }],
    side: { pokemon: [{ ident: 'p1: Mew', item, moves: MOVES, fainted: false }] },
    rqid: 4,
  }) as unknown as Protocol.Request

/** A Pokémon that selected `moves` since it came in, the last one last. */
const front = (...moves: (string | undefined)[]): LockFront => {
  const selected = moves.flatMap((move) => (move === undefined ? [] : [gen5Move(move)]))
  return { monId: 30, selected, worked: selected, bars: () => false }
}

const { choiceLock } = NUMBERS.effects.moveConditions
const LOCK = NUMBERS.battle.constants.CONDITION_CHOICE_LOCK ?? NaN
const set = (move: string, monId = 30) => ({
  command: 'SC_OP_SET_CONDITION',
  args: [monId, LOCK, choiceLock.base + choiceLock.perMove * gen5Move(move)],
})
const cure = (monId = 30) => ({ command: 'SC_OP_CURE_MOVE_CONDITION', args: [monId, LOCK] })

describe('the Choice lock before a turn’s menu', () => {
  const asks = (open: readonly string[], last: string | undefined, item?: string) =>
    choiceLocks().before(NUMBERS, request(open, item), [front(last)])

  it('locks into the one open move that the Pokémon selected last, and only once', () => {
    const locks = choiceLocks()
    const ask = () => locks.before(NUMBERS, request(['psychic']), [front('Psychic')])
    expect(ask()).toEqual([set('Psychic')])
    expect(ask()).toEqual([])
  })

  // Scene: Splash, then Surf in Magic Room, and Showdown opens Splash alone once the room ends.
  it('locks into an open move selected earlier since the send-in', () => {
    const asked = choiceLocks().before(NUMBERS, request(['splash']), [front('Splash', 'Surf')])
    expect(asked).toEqual([set('Splash')])
  })

  // Scene: the holder used the last PP of its move on its very first turn.
  it('locks into the last selected move where the request lists Struggle alone', () => {
    const struggle = only('struggle', { disabled: false })
    const asked = {
      ...struggle,
      side: { pokemon: [{ item: 'choicescarf', moves: MOVES, fainted: false }] },
    } as unknown as Protocol.Request
    expect(choiceLocks().before(NUMBERS, asked, [front('Surf', 'Psychic')])).toEqual([
      set('Psychic'),
    ])
    expect(choiceLocks().before(NUMBERS, asked, [front()])).toEqual([])
    expect(choiceLocks().before(NUMBERS, struggle, [front('Psychic')])).toEqual([])
  })

  it('reads Hidden Power’s ID with its type', () => {
    expect(asks(['hiddenpowerfire'], 'Hidden Power')).toEqual([set('Hidden Power')])
  })

  it.each([
    ['no Choice item', ['psychic'], 'Psychic', 'leftovers'],
    ['no item', ['psychic'], 'Psychic', ''],
    ['no selected move', ['psychic'], undefined, 'choiceband'],
    ['another selected move', ['psychic'], 'Surf', 'choicespecs'],
    ['two open moves', ['psychic', 'surf'], 'Psychic', 'choicescarf'],
    ['every move open', MOVES, 'Psychic', 'choicescarf'],
  ])('sets nothing with %s', (_, open, last, item) => {
    expect(asks(open, last, item)).toEqual([])
  })

  it('cures a lock that the request no longer shows', () => {
    const locks = choiceLocks()
    locks.before(NUMBERS, request(['psychic']), [front('Psychic')])
    const gone = () => locks.before(NUMBERS, request(MOVES, ''), [front('Psychic')])
    expect(gone()).toEqual([cure()])
    expect(gone()).toEqual([])
  })

  // A list of one move says nothing: Struggle where every move is barred, or a move the game locks.
  it.each([
    ['Struggle for a holder', only('struggle', { disabled: false }, 'choicescarf')],
    ['a lock with no PP', only('outrage')],
    ['a switch', { requestType: 'switch', forceSwitch: [true] } as unknown as Protocol.Request],
  ])('leaves the lock as it is for %s', (_, asked) => {
    const locks = choiceLocks()
    locks.before(NUMBERS, request(['psychic']), [front('Psychic')])
    expect(locks.before(NUMBERS, asked, [front('Psychic')])).toEqual([])
    expect(locks.before(NUMBERS, request(['psychic']), [front('Psychic')])).toEqual([])
  })

  it.each(['SC_OP_CLEAR_FOR_SWITCH', 'SC_FAINT'])('forgets the lock after %s', (command) => {
    const locks = choiceLocks()
    const ask = () => locks.before(NUMBERS, request(['psychic']), [front('Psychic')])
    ask()
    locks.sent([{ command, args: [30] }])
    expect(locks.before(NUMBERS, request(MOVES), [front()])).toEqual([])
    expect(ask()).toEqual([set('Psychic')])
  })

  it('passes over a fainted Pokémon', () => {
    const asked = request(['psychic'], 'choicescarf', true)
    expect(choiceLocks().before(NUMBERS, asked, [front('Psychic')])).toEqual([])
  })
})
