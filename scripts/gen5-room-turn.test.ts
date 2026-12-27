import { describe, expect, it } from 'vitest'

import { startOf } from './gen5-room-turn'

describe("a turn's start in the run in Showdown's battle room (#262)", () => {
  // Scene: the machine plays the game at a third of its speed, so 60 frames take 3.3 s.
  it("judges by the game's frames, however long they took", () => {
    expect(startOf({ turn: 1, seconds: 3.31, frames: 60 })).toEqual({
      soon: true,
      saw: 'turn 1 ran 60 frames of the game after the second pick, 3.3 s on this machine',
    })
  })

  // Scene: the page backs out of the first menu by keys again, on a machine that runs the game fast.
  it('misses a menu that the page closes key by key', () => {
    expect(startOf({ turn: 1, seconds: 2.2, frames: 270 }).soon).toBe(false)
  })
})
