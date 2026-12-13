// The sample teams against the pinned Showdown server's own validator (#194), which the live
// battle runs on. It skips without the checkout's build (node scripts/live-server.ts --fetch).
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { PRACTICE_TEAMS } from './live-teams.ts'

const SIM = join(import.meta.dirname, '..', '.cache', 'showdown', 'server', 'dist', 'sim')

interface ServerSim {
  TeamValidator: { get(format: string): { validateTeam(team: unknown[]): string[] | null } }
}

describe.skipIf(!existsSync(SIM))('the sample teams on the pinned server', () => {
  it('each team passes its own format in the server’s validator', () => {
    const sim = createRequire(import.meta.url)(SIM) as ServerSim
    expect(PRACTICE_TEAMS.length).toBeGreaterThanOrEqual(4)
    for (const { name, format, sets } of PRACTICE_TEAMS) {
      const team = JSON.parse(JSON.stringify(sets)) as unknown[]
      expect(sim.TeamValidator.get(format).validateTeam(team), `${format}: ${name}`).toBeNull()
    }
  })
})
