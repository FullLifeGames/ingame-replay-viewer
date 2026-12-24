import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { TRAINER_PICKS } from '../src/gen5/trainer-picks.ts'
import { avatarName, keyOf } from '../src/script/avatar-names.ts'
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

// Scene: Showdown's client draws an old `-dueldisk` avatar as the Wonder Launcher picture, so the
// tie by hand has to give both names one class (#243).
describe('the ties of the dueldisk avatars', () => {
  it.each(['hilbert', 'hilda', 'nate', 'rosa'])('tie %s as the library draws it', (name) => {
    const drawn = libraryName(`${name}-dueldisk`)
    expect(drawn).toBe(`${name}-wonderlauncher`)
    expect(TRAINER_PICKS[keyOf(`${name}-dueldisk`)]).toBeDefined()
    expect(TRAINER_PICKS[keyOf(`${name}-dueldisk`)]).toEqual(TRAINER_PICKS[keyOf(drawn)])
  })
})
