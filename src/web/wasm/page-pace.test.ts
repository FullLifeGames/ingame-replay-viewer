import { describe, expect, it } from 'vitest'

import { PagePace, RunStopped, TURN_BUDGET_MS } from './page-pace'
import { createShared, grant } from './protocol'

/** A pace over plain memory whose clock and whose browser's turns the spec holds. */
function paced() {
  const control = new Int32Array(createShared(2, 'plain').control)
  let now = 0
  let turns = 0
  let onTurn: () => void = () => undefined
  const pace = new PagePace(control, {
    turn: () => {
      turns++
      onTurn()
      return Promise.resolve()
    },
    now: () => now,
  })
  return {
    control,
    pace,
    pass: (ms: number) => {
      now += ms
    },
    turns: () => turns,
    onTurn: (does: () => void) => {
      onTurn = does
    },
  }
}

/** Lets every promise that can settle do so. */
const settle = () => new Promise((done) => setTimeout(done))

/** Plays frames through `pace` until it holds one, and counts those it let go on. */
function playing(pace: PagePace) {
  const seen = { passed: 0, ended: undefined as unknown }
  const play = async () => {
    for (let frame = 1; ; frame++) {
      await pace.wait(frame)
      seen.passed++
    }
  }
  play().catch((error: unknown) => {
    seen.ended = error
  })
  return seen
}

describe('the pace on the page’s own thread (#248)', () => {
  it('holds the first frame until its grant', async () => {
    const { control, pace } = paced()
    const seen = playing(pace)
    await settle()
    expect(seen.passed).toBe(0)
    grant(control, 1)
    await settle()
    expect(seen.passed).toBe(1)
  })

  it('plays ten frames on a grant of ten, with a turn of the browser after each', async () => {
    const { control, pace, turns } = paced()
    const seen = playing(pace)
    grant(control, 10)
    await settle()
    expect(seen.passed).toBe(10)
    expect(turns()).toBe(10)
  })

  it('reads the grant again after the browser’s turn, in which a pause may come', async () => {
    const { control, pace, onTurn, turns } = paced()
    onTurn(() => {
      if (turns() === 3) grant(control, 2)
    })
    grant(control, 10)
    const seen = playing(pace)
    await settle()
    expect(seen.passed).toBe(2)
  })

  it('plays several frames per turn without a limit, within the budget', async () => {
    const { control, pace, pass, turns } = paced()
    grant(control, undefined)
    let passed = 0
    for (let frame = 1; frame <= 13; frame++) {
      await pace.wait(frame)
      passed++
      pass(TURN_BUDGET_MS / 4)
    }
    expect(passed).toBe(13)
    // Frames 1, 5, 9 and 13.
    expect(turns()).toBe(4)
  })

  it('needs no grant for a frame out of sight and still gives the browser its turns', async () => {
    const { pace, pass, turns } = paced()
    for (let i = 0; i < 3; i++) {
      await pace.wait(undefined)
      pass(TURN_BUDGET_MS)
    }
    expect(turns()).toBe(3)
  })

  it('ends the wait for a grant on a stop', async () => {
    const { pace } = paced()
    const seen = playing(pace)
    await settle()
    pace.stop()
    await settle()
    expect(seen.passed).toBe(0)
    expect(seen.ended).toBeInstanceOf(RunStopped)
  })

  it('goes on no further once stopped during the browser’s turn', async () => {
    const { control, pace, onTurn } = paced()
    onTurn(() => {
      pace.stop()
    })
    grant(control, undefined)
    const seen = playing(pace)
    await settle()
    expect(seen.passed).toBe(0)
    expect(seen.ended).toBeInstanceOf(RunStopped)
  })
})
