import { describe, expect, it } from 'vitest'

import {
  ceilingMessage,
  CEILING_SECONDS,
  frameLine,
  ProgressWatch,
  SILENCE_SECONDS,
} from './wasm-run-progress.ts'

const SECOND = 1000

describe("the watch on a stream's progress lines (#130)", () => {
  it('takes 180 s without a frame line for a hang, and 2 h for the ceiling', () => {
    expect(SILENCE_SECONDS).toBe(180)
    expect(CEILING_SECONDS).toBe(7200)
  })

  it('names the ceiling when a stream that prints never ends', () => {
    expect(ceilingMessage('2717609379')).toBe(
      '2717609379: no end after 7200 s, the ceiling for one stream',
    )
  })

  it('reads the line the child prints every 3000 frames', () => {
    expect(frameLine(120_000, 431)).toBe('wasm:run: frame 120000, op 431')
  })

  // 2717609379 at a load of about 11: 244,723 frames in more than 900 s, one line of 3000 frames
  // every 12.3 s (wave 6, stage 7, lane b).
  it("never expires on the slow run's lines, one every 12.3 s for 1000 s", () => {
    const watch = new ProgressWatch(0)
    for (let at = 0, frame = 3000; at <= 1000 * SECOND; at += 12_300, frame += 3000) {
      expect(watch.expired(at)).toBe(false)
      watch.note(frameLine(frame, frame / 100), at)
    }
    expect(watch.frame).toBe(246_000)
  })

  it('expires 180 s after the last frame line and names that frame', () => {
    const watch = new ProgressWatch(0)
    const at = 500 * SECOND
    watch.note(frameLine(120_000, 431), at)
    expect(watch.expired(at + 180 * SECOND - 1)).toBe(false)
    expect(watch.expired(at + 180 * SECOND)).toBe(true)
    expect(watch.message('2717609379')).toBe(
      '2717609379: no frame for 180 s after frame 120000, a hang inside the module',
    )
  })

  it('gives the module load the same limit, after frame 0', () => {
    const watch = new ProgressWatch(20 * SECOND)
    expect(watch.expired(199 * SECOND)).toBe(false)
    expect(watch.expired(200 * SECOND)).toBe(true)
    expect(watch.message('hand-made')).toBe(
      'hand-made: no frame for 180 s after frame 0, a hang inside the module',
    )
  })

  it("counts the game's own lines and other runner lines as no progress", () => {
    const watch = new ProgressWatch(0)
    watch.note('game: frame 6000, op 12', 100 * SECOND)
    watch.note('wasm:run: hand-made: finished first at frame 2916', 150 * SECOND)
    expect(watch.expired(180 * SECOND)).toBe(true)
    expect(watch.frame).toBe(0)
  })

  it('takes a shorter limit and says it in the message', () => {
    const watch = new ProgressWatch(0, 2)
    watch.note(frameLine(3000, 1), SECOND)
    expect(watch.remaining(2 * SECOND)).toBe(SECOND)
    expect(watch.expired(3 * SECOND)).toBe(true)
    expect(watch.remaining(4 * SECOND)).toBe(0)
    expect(watch.message('fake')).toBe(
      'fake: no frame for 2 s after frame 3000, a hang inside the module',
    )
  })
})
