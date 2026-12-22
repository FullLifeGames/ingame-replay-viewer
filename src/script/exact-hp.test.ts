import { describe, expect, it } from 'vitest'

import { buildBattleScript } from './build'
import { exactSides, firstMaxHp } from './exact-hp'
import { DOUBLES_REPLAYS, REPLAYS, replayScript, scriptOf } from './testing'

/** The test replays whose log carries real HP (#218). */
const EXACT = [
  'gen3randombattle-2717609379',
  'gen5randombattle-2732505880',
  'gen8randombattle-2720945002',
  'gen9randombattle-2719775756',
  'gen9randombattle-2719812975',
  'smogtours-gen4ou-690421',
]

const IDS = [...REPLAYS, ...DOUBLES_REPLAYS].map(({ id }) => id)

/** Alice's Zoroark, of 219 HP, is disguised as Latios until Tyranitar's Crunch hits it. */
const DISGUISED = [
  '|gen|9',
  '|player|p1|Alice|1|',
  '|player|p2|Bob|2|',
  '|teamsize|p1|2',
  '|teamsize|p2|1',
  '|start',
  '|switch|p1a: Latios|Latios, M|219/219',
  '|switch|p2a: Tyranitar|Tyranitar, M|100/100',
  '|turn|1',
  '|move|p2a: Tyranitar|Crunch|p1a: Latios',
  '|-damage|p1a: Latios|172/219',
  '|replace|p1a: Zoroark|Zoroark, M',
  '|-end|p1a: Zoroark|Illusion',
  '|turn|2',
  '|switch|p1a: Latios|Latios, M|266/266',
]

describe('exactSides', () => {
  it.each(IDS)('reads both sides of %s alike, real only where the log holds it', (id) => {
    const exact = EXACT.includes(id)
    expect(exactSides(replayScript(id))).toEqual({ near: exact, far: exact })
  })

  it('names one side of a log that holds real HP for that side alone', () => {
    const script = scriptOf(
      '|turn|1',
      '|-damage|p1a: Dugtrio|200/291',
      '|-damage|p2a: Tyranitar|50/100',
    )
    expect(exactSides(script)).toEqual({ near: true, far: false })
  })

  it("reads Showdown's older scale of 48 as percentages", () => {
    const script = scriptOf('|turn|1', '|-damage|p2a: Tyranitar|24/48')
    expect(exactSides(script)).toEqual({ near: false, far: false })
  })

  it('takes no maximum from a faint', () => {
    const script = scriptOf(
      '|turn|1',
      '|-damage|p1a: Dugtrio|200/291',
      '|-damage|p2a: Tyranitar|0 fnt',
    )
    expect(exactSides(script)).toEqual({ near: true, far: false })
  })

  it('names neither side of a log with no HP line', () => {
    const script = buildBattleScript('|gen|9\n|player|p1|Alice|1|\n|player|p2|Bob|2|\n')
    expect(exactSides(script)).toEqual({ near: false, far: false })
  })
})

describe('firstMaxHp', () => {
  it('keeps the first maximum each slot logs, whatever it changes to', () => {
    const script = scriptOf(
      '|turn|1',
      '|switch|p1a: Cradily|Cradily, F|291/291',
      '|-heal|p1a: Cradily|582/582|[silent]',
    )
    // Dugtrio's lead line says 100 of 100.
    expect(firstMaxHp(script).near).toEqual(
      new Map([
        [0, 100],
        [1, 291],
      ]),
    )
  })

  it('gives a disguised Zoroark the maximum of its replace', () => {
    const script = buildBattleScript(DISGUISED.join('\n'))
    expect(script.teams.near.map(({ species }) => species)).toEqual(['Latios', 'Zoroark'])
    // The disguise's lines hold Zoroark's maximum, so Latios's slot has it first.
    expect(firstMaxHp(script)).toEqual({
      near: new Map([
        [0, 219],
        [1, 219],
      ]),
      far: new Map([[0, 100]]),
    })
  })
})
