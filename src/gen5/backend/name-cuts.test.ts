import { describe, expect, it } from 'vitest'

import { nameFallbacks } from './name-cuts.ts'
import type { PartyMon } from './party-mon.ts'
import { REPLAY_NUMBERS } from './replay.fixtures.ts'

const SCIZOR: PartyMon = {
  species: 'Scizor',
  name: 'Scizor',
  nicknamed: false,
  level: 100,
  shiny: false,
  nature: 'Hardy',
  moves: [],
}

// Scene: a party member that no line of the log shows has no line for its row; the build stops
// by the member's name rather than list it at a line of our choice.
describe('nameFallbacks', () => {
  it('fails by name on a member with no line', () => {
    const shown = {
      trainers: { near: { text: 'Al', line: 1 }, far: { text: 'Bo', line: 2 } },
      parties: { near: [SCIZOR], far: [] },
      lines: { near: [], far: [] },
    }
    expect(() => nameFallbacks(shown, REPLAY_NUMBERS)).toThrow(
      'no line of the log shows the name of the near side’s Scizor',
    )
  })
})
