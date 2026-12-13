import { describe, expect, it } from 'vitest'

import { answerAll } from './answer'
import { NO_BATTLE, receive } from './battle'
import { allPicks, choiceOf, drawPick, isDouble, placePicks } from './draw'
import { KNOWN, member, requestLine } from './testing'

const shown = (id: string, target: string) => ({ move: id, id, pp: 8, maxpp: 8, target })
const MOVES = [
  shown('dragonclaw', 'normal'),
  shown('earthquake', 'allAdjacent'),
  shown('helpinghand', 'adjacentAlly'),
  shown('protect', 'self'),
]
const NAMES = ['Garchomp', 'Zapdos', 'Heatran', 'Latias']
const party = (...down: string[]) =>
  NAMES.map((name, at) =>
    member(name, {
      active: at < 2,
      moves: KNOWN,
      ...(down.includes(name) ? { condition: '0 fnt' } : {}),
    }),
  )

function requestOf(fields: object, team = party()) {
  const { request } = receive(NO_BATTLE, requestLine(fields, team))
  if (request === undefined) throw new Error('no request is open')
  return request
}

const TURN = { active: [{ moves: MOVES }, { moves: MOVES }] }

/** A chance that walks a list's members in turn from `start`, so a spec needs no generator. */
const walking = (start: number) => {
  let at = start
  return <T>(list: readonly T[]): T => list[at++ % list.length] as T
}

// Scene: the random player of the practice battle answers a double's request for two places.
describe('a double’s random answer', () => {
  it('tells a double from a single by the places the request asks for', () => {
    expect(isDouble(requestOf(TURN))).toBe(true)
    expect(isDouble(requestOf({ forceSwitch: [true, false] }))).toBe(true)
    expect(isDouble(requestOf({ active: [{ moves: MOVES }] }))).toBe(false)
    expect(isDouble(requestOf({ forceSwitch: [true] }))).toBe(false)
    expect(isDouble(requestOf({ wait: true }))).toBe(false)
  })

  it('lists a place’s moves with each target Showdown asks for, its switches and a pass', () => {
    const picks = placePicks(requestOf(TURN), 0)
    expect(picks.filter(({ kind }) => kind === 'move')).toContainEqual({
      kind: 'move',
      slot: 0,
      target: 1,
    })
    expect(picks).toContainEqual({
      kind: 'move',
      slot: 1,
    })
    expect(picks.at(-1)).toEqual({ kind: 'pass' })
    expect(placePicks(requestOf({ wait: true }), 0)).toEqual([])
  })

  it('draws pairs that answerAll takes', () => {
    const request = requestOf(TURN)
    for (let start = 0; start < 12; start += 1) {
      const drawn = drawPick(request, walking(start))
      expect(drawn?.picks).toHaveLength(2)
      expect(answerAll(request, drawn?.picks ?? [])).toEqual({
        choice: `${drawn?.choice ?? ''}|7`,
      })
    }
    expect(choiceOf(request, [{ kind: 'pass' }, { kind: 'pass' }])).toBeUndefined()
    const empty = requestOf(
      { forceSwitch: [true, true] },
      party('Garchomp', 'Zapdos', 'Heatran', 'Latias'),
    )
    expect(drawPick(empty, walking(0))?.choice).toBe('pass, pass')
  })

  it('falls back to every answer when the draws miss', () => {
    const request = requestOf({ forceSwitch: [true, true] }, party('Garchomp', 'Zapdos'))
    const all = allPicks(request)
    expect(all.map(({ choice }) => choice).sort()).toEqual([
      'switch 3, switch 4',
      'switch 4, switch 3',
    ])
    const misses = <T>(list: readonly T[]): T => list[list.length - 1] as T
    expect(drawPick(request, misses)?.choice).toBe('switch 4, switch 3')
  })
})
