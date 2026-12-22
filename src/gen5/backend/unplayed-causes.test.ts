import { describe, expect, it } from 'vitest'

import { unplayedDetail } from '../../script/details.ts'
import { gen5ScriptOf, NEXT } from '../../script/testing.ts'
import { causeOf, isHeldCause, UNPLAYED_CAUSES, unplayedFallbacks } from './fallbacks.ts'
import { writeScript } from './moves.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// The cause each unplayed fallback carries (#141): the census counts the fallbacks by it, so a
// held action's events read why the action waits whole, and an event no module writes reads
// `no sequence`. The detail says it in the visitor's words (#170, D1). The battle of REPLAY_NUMBERS: Alice's Dugtrio meets Bob's Tyranitar; line NEXT
// is `|turn|1`.

/** The writer's unplayed fallbacks of the short log `|turn|1` and `lines`, by event, line after
 * NEXT and cause. */
const details = (...lines: string[]) =>
  writeScript(gen5ScriptOf('|turn|1', ...lines), NUMBERS).fallbacks.flatMap((one) =>
    one.kind === 'unplayed'
      ? [`${one.event} ${String(one.line - NEXT)}: ${String(causeOf(one))}`]
      : [],
  )

describe('the cause of an action that waits whole', () => {
  it('names several hits for a Bullet Seed that a Rocky Helmet answers between its hits', () => {
    const lines = [
      '|move|p1a: Dugtrio|Bullet Seed|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|90/100',
      '|-damage|p1a: Dugtrio|84/100|[from] item: Rocky Helmet|[of] p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|80/100',
      '|-damage|p2a: Tyranitar|70/100',
      '|-hitcount|p2a: Tyranitar|3',
    ]
    expect(details(...lines)).toEqual(
      ['move 1', 'damage 2', 'damage 4', 'damage 5', 'hitCount 6'].map(
        (at) => `${at}: several hits`,
      ),
    )
  })

  it('names a called move for the Recover that Copycat calls', () => {
    const lines = [
      '|move|p1a: Dugtrio|Copycat|p1a: Dugtrio',
      '|move|p1a: Dugtrio|Recover|p1a: Dugtrio|[from]move: Copycat',
      '|-heal|p1a: Dugtrio|100/100',
    ]
    expect(details(...lines)).toEqual(['move 2: a called move', 'heal 3: a called move'])
  })

  it('names a charge turn for a Solar Beam whose charge a Power Herb skips', () => {
    const lines = [
      '|move|p2a: Tyranitar|Solar Beam||[still]',
      '|-prepare|p2a: Tyranitar|Solar Beam',
      '|-enditem|p2a: Tyranitar|Power Herb',
      '|-anim|p2a: Tyranitar|Solar Beam|p1a: Dugtrio',
    ]
    expect(details(...lines)).toEqual(
      ['move 1', 'prepare 2', 'itemEnd 3', 'anim 4'].map((at) => `${at}: a charge turn`),
    )
  })

  it('names a look alone for an -anim line with no charge before it', () => {
    const lines = [
      '|move|p2a: Tyranitar|Solar Beam||[still]',
      '|-anim|p2a: Tyranitar|Solar Beam|p1a: Dugtrio',
    ]
    expect(details(...lines)).toEqual(['move 1: a look alone', 'anim 2: a look alone'])
  })
})

describe('the cause of an event that no module writes', () => {
  it('names no sequence for Frisk’s -item line after a switch-in', () => {
    const lines = [
      '|switch|p1a: Gengar|Gengar, M|100/100',
      '|-item|p2a: Tyranitar|Leftovers|[from] ability: Frisk|[of] p1a: Gengar',
    ]
    expect(details(...lines)).toEqual(['item 2: no sequence'])
  })
})

// The census keys each event of an action that waits whole by the action's opening move
// (scripts/gen5-census-effect.ts), and reads which causes those are from fallbacks.ts.
describe('the causes of an action that waits whole', () => {
  it('are the five that hold an action, and no cause of a lone event', () => {
    expect(UNPLAYED_CAUSES.filter(isHeldCause)).toEqual([
      'several hits',
      'a called move',
      'a charge turn',
      'a look alone',
      'a doll among the targets',
    ])
  })
})

// Scene: the census counts a Perish Song count by its cause while the page shows the visitor
// words (#170, D1): the fallback carries its cause beside the detail, and no detail names one.
describe('causeOf', () => {
  const [perish] = gen5ScriptOf('|turn|1', '|-start|p1a: Dugtrio|perish3').events.slice(-1)

  it.each(UNPLAYED_CAUSES)('reads %s from the fallback, not from its detail', (cause) => {
    if (perish === undefined) throw new Error('no event')
    const [fallback] = unplayedFallbacks(perish, cause)
    if (fallback === undefined) throw new Error('no fallback')
    expect(causeOf(fallback)).toBe(cause)
    expect(UNPLAYED_CAUSES.filter((each) => fallback.detail.includes(each))).toEqual([])
  })

  it('reads no cause from a fallback of another kind', () => {
    expect(causeOf({ line: 1, kind: 'team', detail: 'x' })).toBeUndefined()
  })
})

// Scene: Dugtrio's Copycat calls Earthquake, which Tyranitar is immune to; a Gen 1 Clamp goes on
// a second turn. Each line of the action says why in words that read right on it (#170): the
// move line is the called move, the lines after it part of it.
describe('the detail of a called move', () => {
  const events = gen5ScriptOf(
    '|turn|1',
    '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar|[from] move: Copycat',
    '|-immune|p2a: Tyranitar',
    '|move|p1a: Dugtrio|Clamp|p2a: Tyranitar|[from] move: Clamp',
    '|-damage|p2a: Tyranitar|90/100',
  ).events.slice(-4)

  it('names the move that called it on the move line and on each line after it', () => {
    const action = events.slice(0, 2)
    expect(
      action.map((event) => unplayedFallbacks(event, 'a called move', action)[0]?.detail),
    ).toEqual([unplayedDetail('calledMove', 'Copycat'), unplayedDetail('called', 'Copycat')])
  })

  it('says a move that names itself repeats by itself', () => {
    const action = events.slice(2)
    expect(
      action.map((event) => unplayedFallbacks(event, 'a called move', action)[0]?.detail),
    ).toEqual([unplayedDetail('repeat', undefined), unplayedDetail('repeat', undefined)])
  })
})

// Scene: Tyranitar's Sky Drop lets Dugtrio fall a turn after a catch that the log does not hold
// (#195, R26). The game has no release of its own for a catch it did not play (one it played frees
// its target, sky-drop.test.ts), so the `-end` line is listed, and its row
// names Sky Drop (plan D6: a pin of today's row).
describe('the end of a Sky Drop', () => {
  it('names Sky Drop on its row', () => {
    const lines = [
      '|move|p2a: Tyranitar|Sky Drop|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|80/100',
      '|-end|p1a: Dugtrio|Sky Drop',
    ]
    const rows = writeScript(gen5ScriptOf('|turn|1', ...lines), NUMBERS).fallbacks
    expect(rows.filter((one) => one.line === NEXT + 3).map((one) => one.detail)).toEqual([
      'Sky Drop: the game plays other events of this kind, but not this one',
    ])
  })

  it('names Sky Drop on its row also when the lift was interrupted', () => {
    const lines = [
      '|move|p2a: Tyranitar|Sky Drop|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|80/100',
      '|-end|p1a: Dugtrio|Sky Drop|[interrupt]',
    ]
    const rows = writeScript(gen5ScriptOf('|turn|1', ...lines), NUMBERS).fallbacks
    expect(rows.filter((one) => one.line === NEXT + 3).map((one) => one.detail)).toEqual([
      'Sky Drop: the game plays other events of this kind, but not this one',
    ])
  })
})
