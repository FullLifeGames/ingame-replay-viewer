import { describe, expect, it } from 'vitest'

import { gen5ScriptOf, NEXT } from '../../script/testing.ts'
import { writeScript } from './moves.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// The invented battle of REPLAY_NUMBERS: Alice's Dugtrio, mon ID 40, against Bob's Tyranitar, mon
// ID 10. Beat Up is a Dark move, so a target with Justified raises its Attack after each hit of the
// loop, and ServerControl_DamageMultiHit runs that reaction between two hits (#202). The raise
// stands in the loop like a Sitrus Berry or an Air Balloon's pop; any other event there waits.

/** What each line after `|turn|1` of the short log writes, by its offset and the commands' names,
 * and the offsets of the lines listed unplayed. */
function played(...lines: string[]) {
  const { actions, fallbacks } = writeScript(gen5ScriptOf('|turn|1', ...lines), NUMBERS)
  const writes = actions
    .flat()
    .filter(({ line, commands }) => line > NEXT && commands.length > 0)
    .map(({ line, commands }) => [line - NEXT, commands.map(({ command }) => command)] as const)
  const listed = fallbacks.flatMap((one) => (one.kind === 'unplayed' ? [one.line - NEXT] : []))
  return { writes, listed }
}

const BEAT_UP = '|move|p1a: Dugtrio|Beat Up|p2a: Tyranitar'
const RAISE = ['|-ability|p2a: Tyranitar|Justified|boost', '|-boost|p2a: Tyranitar|atk|1']

describe('a multi-hit whose target raises a stat between the hits', () => {
  it('plays both hits, each raise in its pop-up, and the count', () => {
    const { writes, listed } = played(
      BEAT_UP,
      '|-damage|p2a: Tyranitar|80/100',
      ...RAISE,
      '|-damage|p2a: Tyranitar|60/100',
      ...RAISE,
      '|-hitcount|p2a: Tyranitar|2',
    )
    expect(listed).toEqual([])
    const names = writes.map(([, commands]) => commands.join(' '))
    expect(names.filter((one) => one.startsWith('SC_ABILITY_POPUP_IN'))).toHaveLength(2)
    expect(writes.map(([at]) => at)).toEqual([1, 2, 3, 5, 6, 8])
  })

  it('still waits whole for a raise by an ability that is no raiser', () => {
    const { listed } = played(
      BEAT_UP,
      '|-damage|p2a: Tyranitar|80/100',
      '|-ability|p2a: Tyranitar|Sand Stream|boost',
      '|-boost|p2a: Tyranitar|atk|1',
      '|-damage|p2a: Tyranitar|60/100',
      '|-hitcount|p2a: Tyranitar|2',
    )
    expect(listed).toContain(1)
  })
})
