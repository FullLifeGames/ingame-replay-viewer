// The line of a pick that stands on Showdown, by the place it was made in (#270). The battles that
// bring the other lines are in emerald-late.test.ts, emerald-sent.test.ts and emerald-waits.test.ts.
import { describe, expect, it } from 'vitest'

import { HELD_LINE, HELD_WAITS, OWN_LINE, OWN_WAITS } from '../practice/live-said'
import { StatusLine } from './emerald-status'
import { EMERALD } from './emerald-words'

function lineOver(under: string) {
  const said: string[] = []
  const status = new StatusLine((line) => said.push(line))
  status.tell(under, undefined)
  return { status, last: () => said.at(-1) }
}

describe.each([
  ['on the way to the turn', EMERALD.catchingUp, OWN_WAITS, HELD_WAITS],
  ['with the game in sight', EMERALD.playing, OWN_LINE, HELD_LINE],
])('the line of a pick that stands, %s', (_, under, own, held) => {
  it('names Showdown for one made there, and no place for one from before a reload', () => {
    const { status, last } = lineOver(under)
    status.own('unknown')
    expect(last()).toBe(held)
    status.own('showdown')
    expect(last()).toBe(own)
  })

  it.each(['unknown', 'showdown'] as const)('goes with the pick: %s', (place) => {
    const { status, last } = lineOver(under)
    status.own(place)
    status.own(undefined)
    expect(last()).toBe(under)
  })
})
