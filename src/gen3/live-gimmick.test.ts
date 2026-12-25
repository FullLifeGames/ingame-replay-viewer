import { describe, expect, it } from 'vitest'

import { GIMMICK_WORDS } from './live-gimmick'
import { GIMMICK } from './stream/format'

describe('the stream’s gimmicks', () => {
  it('each has Showdown’s word, and none has none', () => {
    expect(Object.keys(GIMMICK_WORDS).sort()).toEqual(Object.keys(GIMMICK).sort())
    expect(GIMMICK_WORDS).toMatchObject({
      none: undefined,
      mega: 'mega',
      ultraBurst: 'ultra',
      zMove: 'zmove',
      dynamax: 'max',
      tera: 'terastallize',
    })
  })
})
