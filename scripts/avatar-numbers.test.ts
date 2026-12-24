import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { avatarName } from '../src/script/avatar-names.ts'
import { ASKED, AVATAR_NUMBERS, avatarNumbers, libraryName } from './avatar-numbers.ts'

describe('the table of avatar numbers (#232)', () => {
  const table = JSON.parse(readFileSync(AVATAR_NUMBERS, 'utf8')) as Record<string, string>

  it("is the library's, so a new release of it asks for a new run of the generator", () => {
    expect(Object.keys(table).length).toBeGreaterThan(200)
    expect(table).toEqual(avatarNumbers())
  })

  it('gives the pages the name the library gives, for every number and a padded one', () => {
    const asked = [...Array.from({ length: ASKED }, (_, index) => String(index)), '007', '0266']
    const apart = asked.filter((avatar) => avatarName(avatar) !== libraryName(avatar))
    expect(apart).toEqual([])
  })
})
