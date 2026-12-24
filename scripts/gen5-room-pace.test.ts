import { describe, expect, it } from 'vitest'

import { type Figure, paceLines } from './gen5-room-pace'

const of = (place: Figure['place'], pace: Figure['pace'], list: number[]): Figure[] =>
  list.map((fps) => ({ place, pace, fps }))

describe('the pace in a tab and in the frame (#247)', () => {
  it('sets the middle figures side by side', () => {
    const figures = [
      ...of('tab', 'uncapped', [20, 30, 10]),
      ...of('frame', 'uncapped', [15, 9, 40]),
    ]
    expect(paceLines(figures)).toEqual([
      'uncapped: tab 20.0, 30.0, 10.0 (middle 20.0); frame 15.0, 9.0, 40.0 (middle 15.0); the frame at 75 % of the tab',
    ])
  })

  it('says nothing of a pace that was not measured in both', () => {
    expect(paceLines(of('tab', 'normal', [15]))).toEqual([])
  })
})
