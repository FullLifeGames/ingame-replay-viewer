// The line of a pick that stands on Showdown, by the place it was made in (#270). The battles that
// bring the other lines are in emerald-late.test.ts, emerald-sent.test.ts and emerald-waits.test.ts.
import { describe, expect, it } from 'vitest'

import { HELD_LINE, OWN_LINE } from '../practice/live-said'
import { StatusLine } from './emerald-status'
import { EMERALD } from './emerald-words'

function lineOver(under: string) {
  const said: string[] = []
  const status = new StatusLine((line) => said.push(line))
  status.tell(under, undefined)
  return { status, last: () => said.at(-1) }
}

const CATCHING = 'Your pick stands. Emerald is catching up.'
const STARTING = 'Your pick stands. Emerald is starting.'

describe.each([
  [
    'on the way to the turn',
    EMERALD.catchingUp,
    'You picked on Showdown. Emerald is catching up.',
    CATCHING,
  ],
  [
    'on the way while the other player picks',
    EMERALD.catchingUpWaits,
    'You picked on Showdown. Emerald is catching up.',
    CATCHING,
  ],
  [
    'while the game starts',
    EMERALD.starting,
    'You picked on Showdown. Emerald is starting.',
    STARTING,
  ],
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

// Scene: the player picked at turn 1, reloaded Showdown and pressed the button (test of stage 3).
describe('the line of a standing pick from the start to the first menu', () => {
  it('says that Emerald starts while the opening plays, and offers the menu once it is open', () => {
    const { status, last } = lineOver(EMERALD.starting)
    status.own('unknown')
    status.opens(EMERALD.playing, 'unknown')
    expect(last()).toBe(STARTING)
    status.own(undefined)
    expect(last()).toBe(EMERALD.playing)
    status.own('unknown')
    expect(last()).toBe(STARTING)
    status.opened('Pick in the game.', 'unknown')
    expect(last()).toBe(HELD_LINE)
  })

  it('ends the start with a first menu that the battle left behind', () => {
    const { status, last } = lineOver(EMERALD.starting)
    status.opens(EMERALD.playing, undefined)
    status.left()
    status.own('unknown')
    expect(last()).toBe(HELD_LINE)
  })

  it('writes the standing line anew as it closes that menu', () => {
    const { status, last } = lineOver(EMERALD.starting)
    status.own('showdown')
    status.opens(EMERALD.playing, 'showdown')
    status.left()
    expect(last()).toBe(OWN_LINE)
    status.own(undefined)
    expect(last()).toBe(EMERALD.playing)
  })

  it('stays with the game at the turn it went to', () => {
    const { status, last } = lineOver(EMERALD.catchingUp)
    status.own('unknown')
    status.opens(EMERALD.playing, 'unknown')
    expect(last()).toBe(HELD_LINE)
  })
})
