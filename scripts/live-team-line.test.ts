import { describe, expect, it } from 'vitest'

import { TEAMS_KEY, teamLine } from './live-team-line.ts'

describe('a team in the clients’ storage', () => {
  it('is one line of the key both clients read', () => {
    expect(TEAMS_KEY).toBe('showdown_teams')
    expect(teamLine({ name: 'A, B and 4 more', format: 'gen5ou', team: 'x|y' })).toBe(
      'gen5ou]A, B and 4 more|x|y',
    )
  })

  it('refuses a name the line cannot hold', () => {
    for (const name of ['a/b', 'a|b', 'a\nb']) {
      expect(() => teamLine({ name, format: 'gen5ou', team: 'x' })).toThrow(RangeError)
    }
  })
})
