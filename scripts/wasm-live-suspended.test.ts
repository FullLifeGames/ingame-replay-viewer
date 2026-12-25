// The Node run's page side for a module on one thread (#248), over the fake module of the page's spec.
import { describe, expect, it } from 'vitest'

import {
  fakePlace,
  type FakeGame,
  HELD,
  heldInstructions,
} from '../src/web/wasm/own-thread-testing.ts'
import { createShared } from '../src/web/wasm/protocol.ts'
import { playSuspended } from './wasm-live-suspended.ts'
import { type Act, type FrameView, readLiveLayouts } from './wasm-run-hook.ts'

const LAYOUTS = readLiveLayouts()

function play(step: (view: FrameView, game: FakeGame) => Partial<Act>, trap?: number) {
  const frame = (at: number) => {
    if (at === trap) throw new Error('unreachable')
  }
  const { start, load } = fakePlace(createShared(2, 'plain'), { frame })
  const hook = {
    stream: start.stream,
    step: (view: FrameView, game: FakeGame): Act => ({
      held: 0,
      shots: [],
      done: false,
      ...step(view, game),
    }),
  }
  return playSuspended(start, hook, LAYOUTS, load)
}

describe('a live run through the suspended module (#248)', () => {
  it('steps once per frame, in order, and keeps the frames the run asks for', async () => {
    const seen: number[] = []
    const frames = await play(({ frame }) => {
      seen.push(frame)
      return { shots: frame === 2 ? ['two'] : [], done: frame === 5 }
    })
    expect(seen).toEqual([1, 2, 3, 4, 5])
    expect([...frames.keys()]).toEqual(['two'])
    expect(frames.get('two')).toMatchObject({ width: 240, height: 160 })
    expect([...(frames.get('two')?.rgb.subarray(0, 4) ?? [])]).toEqual([0xff, 0, 0, 0xff])
  })

  it('gives the game a part before its next frame', async () => {
    const held: number[][] = []
    await play(({ frame }, game) => {
      held.push(heldInstructions(game))
      return { ...(frame === 1 && { append: Uint8Array.of(9) }), done: frame === 2 }
    })
    expect(held).toEqual([HELD, [...HELD, 9]])
  })

  it('fails with the run’s own fault and with the game’s', async () => {
    const fault = play(() => {
      throw new Error('another pick')
    })
    await expect(fault).rejects.toThrow('another pick')
    await expect(play(() => ({}), 3)).rejects.toThrow(
      'after 2 frames: The game stopped: unreachable',
    )
  })
})
