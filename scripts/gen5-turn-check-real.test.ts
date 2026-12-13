// The condition turn check on pokebw2's real numbers (#202): the turns the game's values hold for
// Taunt and Encore are those Showdown's simulator plays, so the check of their last turn clears them
// in the client and no cure goes before their line. CI generates the file before the check, so there
// a missing file fails the guard; on a machine without it the relation skips. CI's log is public,
// so the assertions name conditions and booleans alone.
import { existsSync, readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { conditionGame } from '../src/gen5/backend/live-conditions-testing.ts'
import { writeScript } from '../src/gen5/backend/moves.ts'
import type { Bw2Numbers } from '../src/gen5/bw2-numbers.ts'
import { buildBattleScript } from '../src/script/build.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

const FILE = GEN5_PATHS.bw2Json

it.runIf(Boolean(process.env.CI))('finds build/gen5/bw2.json under CI', () => {
  expect(existsSync(FILE), 'build/gen5/bw2.json exists').toBe(true)
})

describe.skipIf(!existsSync(FILE))('the condition turn check on the real numbers', () => {
  // Scene: Shuckle's Taunt and Encore run out on Blissey, and its Wrap ends a turn before the most
  // turns or with them, as Showdown draws it.
  it('clears a Taunt and an Encore in the client as Showdown ends them', () => {
    const numbers = JSON.parse(readFileSync(FILE, 'utf8')) as Bw2Numbers
    const script = buildBattleScript(conditionGame().live.p1.log, 'p1')
    const ended = script.events.flatMap((one) => (one.kind === 'effectEnd' ? [one] : []))
    expect(ended.map(({ effect }) => effect.name)).toEqual(['Taunt', 'Encore', 'Wrap'])
    const written = writeScript(script, numbers).actions.flat()
    const cured = ended.filter(({ line }) =>
      written.some(
        (event) =>
          event.line === line &&
          event.commands.some(({ command }) => command === 'SC_OP_CURE_MOVE_CONDITION'),
      ),
    )
    expect(cured.map(({ effect }) => effect.name).filter((name) => name !== 'Wrap')).toEqual([])
  })
})
