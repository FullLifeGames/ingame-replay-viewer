import { describe, expect, it } from 'vitest'

import { gen5ScriptOf, NEXT } from '../../script/testing.ts'
import { writeScript } from './moves.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// The invented battle of REPLAY_NUMBERS: Alice's Dugtrio, mon ID 40, against Bob's Tyranitar, mon
// ID 10. A contact ability answers one hit of a multi-hit, so ServerControl_DamageMultiHit's loop
// holds its status with the pop-up (#224), and after the hit that knocks the holder out it comes
// before ServerControl_CheckFainted. The orders are those of Showdown's logs.
const DUGTRIO = 40

/** The commands of each line after `|turn|1` by its offset, each as its name and first argument,
 * and the offsets of the lines listed unplayed. */
function played(...lines: string[]) {
  const { actions, fallbacks } = writeScript(gen5ScriptOf('|turn|1', ...lines), NUMBERS)
  const all = actions.flat()
  const at = (offset: number): string[] =>
    all.flatMap((event) =>
      event.line === NEXT + offset
        ? event.commands.map(({ command, args }) => `${command} ${String(args[0])}`)
        : [],
    )
  const listed = fallbacks.flatMap((one) => (one.kind === 'unplayed' ? [one.line - NEXT] : []))
  return { at, listed }
}

const TAIL_SLAP = '|move|p2a: Tyranitar|Tail Slap|p1a: Dugtrio'
const STATIC = '|-status|p2a: Tyranitar|par|[from] ability: Static|[of] p1a: Dugtrio'
const BERRY = ['|-enditem|p2a: Tyranitar|Lum Berry|[eat]', '|-curestatus|p2a: Tyranitar|par|[msg]']

/** The status in its holder's pop-up, and the pop-up's end where `closes`. */
const status = (closes: boolean) => [
  `SC_ABILITY_POPUP_IN ${String(DUGTRIO)}`,
  'SC_OP_SET_CONDITION 10',
  'SC_SET_GAUGE_STATUS 10',
  expect.stringMatching(/^SC_EFFECT_BY_POS /) as unknown,
  expect.stringMatching(/^SC_MSG_SET /) as unknown,
  ...(closes ? [`SC_ABILITY_POPUP_OUT ${String(DUGTRIO)}`] : []),
]
const OUT = `SC_ABILITY_POPUP_OUT ${String(DUGTRIO)}`
const FAINT = `SC_FAINT ${String(DUGTRIO)}`
const hit = expect.arrayContaining([expect.stringMatching(/^SC_MOVE_ANIM /)]) as unknown

describe('a status by an ability between two hits', () => {
  it('plays in its place, between the hits', () => {
    const { at, listed } = played(
      TAIL_SLAP,
      '|-damage|p1a: Dugtrio|80/100',
      STATIC,
      '|-damage|p1a: Dugtrio|60/100',
      '|-hitcount|p1a: Dugtrio|2',
    )
    expect(listed).toEqual([])
    expect(at(2)).toEqual(hit)
    expect(at(3)).toEqual(status(true))
    expect(at(4)).toEqual(hit)
  })

  it("keeps the berry's cure inside the pop-up", () => {
    const { at, listed } = played(
      TAIL_SLAP,
      '|-damage|p1a: Dugtrio|80/100',
      STATIC,
      ...BERRY,
      '|-damage|p1a: Dugtrio|60/100',
      '|-hitcount|p1a: Dugtrio|2',
    )
    expect(listed).toEqual([])
    expect(at(3)).toEqual(status(false))
    expect(at(5).at(-1)).toBe(OUT)
    expect(at(6)).toEqual(hit)
  })

  it('plays with the Synchronize that it wakes', () => {
    const { at, listed } = played(
      TAIL_SLAP,
      '|-damage|p1a: Dugtrio|80/100',
      STATIC,
      '|-activate|p2a: Tyranitar|ability: Synchronize',
      '|-status|p1a: Dugtrio|par',
      '|-damage|p1a: Dugtrio|60/100',
      '|-hitcount|p1a: Dugtrio|2',
    )
    expect(listed).toEqual([])
    expect(at(4)).toEqual(['SC_ABILITY_POPUP_IN 10'])
    expect(at(5).slice(-2)).toEqual(['SC_ABILITY_POPUP_OUT 10', OUT])
  })
})

describe("a status by an ability after a knock-out's last hit", () => {
  it("comes before the target's faint", () => {
    const { at, listed } = played(
      TAIL_SLAP,
      '|-damage|p1a: Dugtrio|30/100',
      '|-damage|p1a: Dugtrio|0 fnt',
      STATIC,
      '|faint|p1a: Dugtrio',
      '|-hitcount|p1: Dugtrio|2',
    )
    expect(listed).toEqual([])
    expect(at(3)).not.toContain(FAINT)
    expect(at(4).slice(0, -1)).toEqual(status(true))
    expect(at(4).at(-1)).toBe(FAINT)
  })

  it("comes before the faint with the berry's cure too", () => {
    const { at, listed } = played(
      TAIL_SLAP,
      '|-damage|p1a: Dugtrio|0 fnt',
      STATIC,
      ...BERRY,
      '|faint|p1a: Dugtrio',
      '|-hitcount|p1: Dugtrio|1',
    )
    expect(listed).toEqual([])
    expect(at(3)).toEqual(status(false))
    expect(at(5).slice(-2)).toEqual([OUT, FAINT])
  })
})

describe('a multi-hit with a status and an event of no run between its hits', () => {
  it.each([
    ['an item that hurts the attacker', '|-damage|p2a: Tyranitar|84/100|[from] item: Rocky Helmet'],
    ['a status with no ability before it', '|-status|p2a: Tyranitar|slp'],
  ])('waits whole for %s', (_, line) => {
    const { listed } = played(
      TAIL_SLAP,
      '|-damage|p1a: Dugtrio|80/100',
      line,
      '|-damage|p1a: Dugtrio|60/100',
      '|-hitcount|p1a: Dugtrio|2',
    )
    expect(listed).toContain(1)
  })
})
