import { describe, expect, it } from 'vitest'

import { lineVerdict, noSampleIn } from './live-room-reload.ts'

describe('the silence of a game on its way (#260)', () => {
  it('holds while no look finds a sample', () => {
    expect(noSampleIn([0, 0])).toEqual({ ok: true, saw: '2 looks on the way, no samples written' })
  })

  it('fails on a sample, and without a look', () => {
    expect(noSampleIn([0, 64])).toEqual({
      ok: false,
      saw: '2 looks on the way, 64 samples written',
    })
    expect(noSampleIn([]).ok).toBe(false)
  })
})

describe('the line of a pick that stands (#270)', () => {
  const wanted = 'You picked on Showdown. Waiting for the other player.'

  it('passes the line as wanted', () => {
    expect(lineVerdict(wanted, wanted)).toEqual({ ok: true, saw: `the line reads "${wanted}"` })
  })

  it('fails on another line, and where no line was read', () => {
    expect(lineVerdict('Emerald is catching up.', wanted)).toEqual({
      ok: false,
      saw: `the line reads "Emerald is catching up.", not "${wanted}"`,
    })
    expect(lineVerdict('', wanted)).toEqual({ ok: false, saw: 'no line read' })
    expect(lineVerdict(undefined, wanted).ok).toBe(false)
  })
})
