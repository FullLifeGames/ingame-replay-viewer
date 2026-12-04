// The lines that only a double logs (#157): the backend refuses a double before it translates
// one, so their events have handlers that refuse them by name until doubles play.
import { describe, expect, it } from 'vitest'

import type { ScriptEvent } from '../../script/events'
import { DOUBLES_NEXT, doublesScriptOf, eventsAt, scriptOf } from '../../script/testing'
import { Gen3Error } from '../errors'
import { translate } from './index'

const SINGLE = scriptOf()

/** Translates a single that holds `event` at its end, as no log gives one. */
const withEvent = (event: ScriptEvent) => () =>
  translate({ ...SINGLE, events: [...SINGLE.events, event] })

describe('the battle type of the stream (#160)', () => {
  it("is a single's or a double's, as the battle script's", () => {
    expect(translate(SINGLE).battleType).toBe('single')
    expect(translate(doublesScriptOf()).battleType).toBe('double')
  })
})

describe("a double's event", () => {
  it.each([
    ['|swap|p2b: Zapdos|0', 'swap'],
    ['|-waiting|p1a: Dugtrio|p1b: Skarmory', 'waiting'],
    ['|-combine', 'combine'],
  ])('is refused by name: %j', (text, kind) => {
    const [event] = eventsAt(doublesScriptOf(text), DOUBLES_NEXT)
    if (event === undefined) throw new Error(`no event for ${text}`)

    expect(withEvent(event)).toThrow(Gen3Error)
    expect(withEvent(event)).toThrow(`the stream plays no doubles, so it has no "${kind}"`)
  })
})
