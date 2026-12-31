import { describe, expect, it } from 'vitest'

import { sampleOf, speedVerdict } from './gen5-room-large-verdict'

const line = (core: string, fps: string) =>
  `Black 2 speed: 40.0 frames a second over 10 s, ${fps} over 60 s (a DS draws 59.8); ` +
  `ms a frame: ${core} in the core, 0.3 in the page’s hook; layout top; canvas 768x576 shown at 768x576`

describe('a sample of the speed line', () => {
  it('reads the core’s time, the rate over the minute and the picture’s size', () => {
    expect(sampleOf(line('20.5', '33.1'))).toEqual({ coreMs: 20.5, fps: 33.1, shown: '768x576' })
  })

  it('gives none of a line with nothing measured', () => {
    expect(
      sampleOf('Black 2 speed: not measured yet; ms a frame: not measured yet'),
    ).toBeUndefined()
  })
})

const sample = (coreMs: number, shown = '768x576') => ({ coreMs, fps: 30, shown })
const small = (coreMs: number) => sample(coreMs, '512x384')

describe('the speed of the larger picture against the smaller', () => {
  it('passes where the middles of the core’s time differ by under 7 %', () => {
    const verdict = speedVerdict(
      [sample(21), sample(40), sample(20)],
      [small(20), small(20), small(1)],
    )
    expect(verdict.ok).toBe(true)
    expect(verdict.saw).toContain('21.0 against 20.0')
  })

  it('fails at 7 % and more, in either direction', () => {
    expect(speedVerdict([sample(21.4)], [small(20)]).ok).toBe(false)
    expect(speedVerdict([sample(18.5)], [small(20)]).ok).toBe(false)
  })

  it('fails without a sample, and where both sizes showed one picture', () => {
    expect(speedVerdict([], []).ok).toBe(false)
    expect(speedVerdict([sample(20)], [sample(20)]).ok).toBe(false)
  })
})
