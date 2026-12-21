// What the viewer's game holds (#215): the replay a run plays or a press on Start waits to run,
// and the stream Restart plays.
import { describe, expect, it } from 'vitest'

import { heldReplay, type HeldRun } from './held'
import { TickClock } from './clock'
import { CONTROL } from './protocol'

const run = (summary: object, failure?: string): HeldRun => ({
  summary,
  failure,
  clock: new TickClock('1x', 0),
  control: new Int32Array(Object.keys(CONTROL).length),
})

const P1 = { near: 'p1' }
const P2 = { near: 'p2' }

describe('what the viewer holds', () => {
  it('holds the replay of the run that plays, and nothing once it is over', () => {
    let current: HeldRun | undefined
    const held = heldReplay(() => current)
    expect(held.holds(P1)).toBe(false)
    current = run(P1)
    expect(held.holds(P1)).toBe(true)
    expect(held.holds(P2)).toBe(false)
    current = run(P1, 'the game stopped')
    expect(held.holds(P1)).toBe(false)
  })

  it('holds the replay a press waits to run over the one that plays', async () => {
    const held = heldReplay(() => run(P1))
    let release = (): void => undefined
    const press = held.pressing(
      P2,
      () =>
        new Promise<void>((resolve) => {
          release = resolve
        }),
    )
    expect(held.holds(P2)).toBe(true)
    expect(held.holds(P1)).toBe(false)
    held.aim(P1)
    expect(held.holds(P1)).toBe(true)
    release()
    await press
    expect(held.holds(P1)).toBe(true)
  })

  it('gives up a press that failed', async () => {
    const held = heldReplay(() => undefined)
    await expect(held.pressing(P1, () => Promise.reject(new Error('no dump')))).rejects.toThrow(
      'no dump',
    )
    expect(held.holds(P1)).toBe(false)
  })

  it('turns the stream Restart plays only for the replay it was', () => {
    const held = heldReplay<{ summary?: object }>(() => undefined)
    const ran = { summary: P1 }
    held.ran(ran)
    held.turned(P2, { summary: P1 })
    expect(held.last()).toBe(ran)
    const turned = { summary: P2 }
    held.turned(P1, turned)
    expect(held.last()).toBe(turned)
    held.turned(P2, undefined)
    expect(held.last()).toBe(turned)
  })
})
