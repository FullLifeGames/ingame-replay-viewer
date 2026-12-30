import { describe, expect, it } from 'vitest'

import { frameFault, type Seen } from '../e2e/live-room-seen'
import { viewFaults } from './live-room-view'

const SCENE = { left: 0, top: 56, width: 640, height: 360 }
const view: Seen = {
  scene: SCENE,
  room: { left: 0, top: 56, width: 1600, height: 844 },
  frame: undefined,
  focus: 'room',
  line: false,
  muted: false,
  window: { width: 1600, height: 900 },
}

// Scene: the player pressed "Close the game" (#247).
describe("Showdown's view after the close", () => {
  it('stands as before the press', () => {
    const after = { ...view, scene: { ...SCENE, top: 56.4 }, focus: 'elsewhere' } as const
    expect(viewFaults(view, after)).toEqual([])
  })

  it.each([
    [{ frame: SCENE }, 'the frame still shows'],
    [{ muted: true }, "Showdown's sound is not as before"],
    [{ scene: { ...SCENE, left: 40 } }, 'the scene was at'],
    [{ scene: undefined }, 'the scene was at'],
    // Scene: the frame is gone, and the chat still begins where the larger frame ended (#268).
    [{ larger: { width: 772, buttons: 627 } }, 'the column is still 772 px wide'],
  ])('names what differs: %j', (change, fault) => {
    const faults = viewFaults(view, { ...view, ...change })
    expect(faults).toHaveLength(1)
    expect(faults[0]).toContain(fault)
  })
})

// Scene: a spec presses "Top screen" in a larger frame and waits until the top screen stands (#268).
// A frame that still stands for the screens before must not end the wait.
describe('the larger frame', () => {
  const AT = { left: 0, top: 56 }
  const BESIDE = { frame: { ...AT, width: 864, height: 371 }, larger: { width: 864, buttons: 374 } }
  const STACKED = { frame: { ...AT, width: 772, height: 844 }, larger: { width: 772 } }

  const now = (larger: typeof BESIDE | typeof STACKED): Seen => ({ ...view, ...larger })
  const OTHER = 'larger, for other screens'

  it('of both screens beside each other leaves the buttons their place', () => {
    expect(frameFault(now(BESIDE), true, 'side')).toBeUndefined()
    // As a spec asks that leaves the choice to the window.
    expect(frameFault(now(BESIDE), false)).toBeUndefined()
    expect(frameFault(now(BESIDE), true)).toBe(OTHER)
  })

  it('of both screens stacked reaches the room’s foot', () => {
    expect(frameFault(now(STACKED), true)).toBeUndefined()
    expect(frameFault(now(STACKED), true, 'top')).toBe(OTHER)
  })
})
