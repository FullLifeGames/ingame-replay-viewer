import { describe, expect, it } from 'vitest'

import { noSampleIn } from './live-room-reload.ts'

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
