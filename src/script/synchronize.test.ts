import { describe, expect, it } from 'vitest'

import type { ScriptEvent } from './events'
import { stillMoveTarget } from './synchronize'
import { gen5ScriptOf, NEXT } from './testing'

const eventsOf = (...lines: string[]) =>
  gen5ScriptOf('|turn|1', ...lines).events.filter(({ line }) => line > NEXT)

const targetOf = (events: ScriptEvent[]) => {
  const move = events.find((event) => event.kind === 'move')
  return move && stillMoveTarget(move, events)
}

const FAILS = (at: string) => [`|-activate|${at}|ability: Synchronize`, `|-fail|${at}`]
const STILL = '|move|p1a: Dugtrio|Return||[still]'
const foe = { side: 'far', index: 0 }

describe('stillMoveTarget', () => {
  it("is Synchronize's holder, where the holder is another Pokémon than the user", () => {
    expect(targetOf(eventsOf(STILL, ...FAILS('p2a: Tyranitar')))).toMatchObject(foe)
  })

  it('is the damaged Pokémon, where the holder is the user', () => {
    const events = eventsOf(
      STILL,
      '|-damage|p1a: Dugtrio|90/100|[from] recoil',
      '|-damage|p2a: Tyranitar|70/100',
      ...FAILS('p1a: Dugtrio'),
    )
    expect(targetOf(events)).toMatchObject(foe)
  })

  it('is undefined where the holder is the user and the move damaged nobody', () => {
    expect(targetOf(eventsOf(STILL, ...FAILS('p1a: Dugtrio')))).toBeUndefined()
  })

  it('is undefined for a move that is not still, and for another failure', () => {
    const shown = '|move|p1a: Dugtrio|Toxic|p2a: Tyranitar'
    expect(targetOf(eventsOf(shown, ...FAILS('p2a: Tyranitar')))).toBeUndefined()
    expect(targetOf(eventsOf(STILL, `|-fail|p1a: Dugtrio`))).toBeUndefined()
  })
})
