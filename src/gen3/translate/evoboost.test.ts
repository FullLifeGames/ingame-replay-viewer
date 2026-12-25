// Eevee's Z-Move, Extreme Evoboost (#252): a status Z-Move of its own, which Showdown writes with
// no `[zeffect]` and no `Z-`. Its five raises are the move's own lines, so they follow the "used"
// line. The logs are the simulator's, of a Gen 7 battle and of a Gen 9 National Dex one.
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build'
import { buildGen3Stream } from '../backend'
import { plain, withoutAvatars } from '../testing'

const SINGLE = ['|switch|p1a: Eevee|Eevee, F|100/100', '|switch|p2a: Blissey|Blissey, F|100/100']

const DOUBLE = [
  '|switch|p1a: Eevee|Eevee, F|100/100',
  '|switch|p1b: Snorlax|Snorlax, M|100/100',
  '|switch|p2a: Blissey|Blissey, F|100/100',
  '|switch|p2b: Chansey|Chansey, F|100/100',
]

const SIDES = { p1: 'p2', p2: 'p1' } as const

/** A log of `gen` in which the Eevee of `side` uses its Z-Move. */
function logOf(gen: number, side: keyof typeof SIDES, double: boolean): string {
  const leads = (double ? DOUBLE : SINGLE).map((line) =>
    side === 'p1'
      ? line
      : line.replace(/p([12])/, (_, at) => `p${SIDES[`p${at as '1' | '2'}`].slice(1)}`),
  )
  const who = `${side}a: Eevee`
  const lines = [
    `|gen|${String(gen)}`,
    ...(double ? ['|gametype|doubles'] : []),
    '|player|p1|Alice|1|',
    '|player|p2|Bob|2|',
    '|teamsize|p1|6',
    '|teamsize|p2|6',
    '|start',
    ...leads,
    '|turn|1',
    `|-zpower|${who}`,
    `|move|${who}|Extreme Evoboost|${who}`,
    ...['atk', 'def', 'spa', 'spd', 'spe'].map((stat) => `|-boost|${who}|${stat}|2`),
  ]
  return `${lines.join('\n')}\n`
}

describe.each([7, 9])('Extreme Evoboost in Gen %i', (gen) => {
  it.each([
    ['p1', false],
    ['p2', false],
    ['p1', true],
    ['p2', true],
  ] as const)('plays as a Z-Move for %s (double: %s)', (side, double) => {
    const script = withoutAvatars(buildBattleScript(logOf(gen, side, double)))
    const stream = buildGen3Stream(script)
    const steps = stream.instructions.map(({ instruction }) => plain(instruction))
    const who = side === 'p1' ? 'Eevee' : 'The opposing Eevee'
    const texts = steps.filter((step) => typeof step === 'string')

    expect(texts).toContain(`${who} surrounded itself with its Z-Power!`)
    expect(texts).toContain(`${who} used Extreme Evoboost!`)
    expect(texts.indexOf(`${who}'s Attack rose sharply!`)).toBeGreaterThan(
      texts.indexOf(`${who} used Extreme Evoboost!`),
    )
    expect(steps.filter((step) => typeof step !== 'string' && step.op === 'zPower')).toHaveLength(1)
  })
})
