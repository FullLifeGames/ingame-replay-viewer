import { describe, expect, it } from 'vitest'

import { gen5ScriptOf, NEXT } from '../../script/testing.ts'
import { isHeldCause, UNPLAYED_CAUSES } from './fallbacks.ts'
import { writeScript } from './moves.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// The cause each unplayed fallback names (#141): the census counts the fallbacks by it, so a
// held action's events read why the action waits whole, and an event no module writes reads
// `no sequence`. The battle of REPLAY_NUMBERS: Alice's Dugtrio meets Bob's Tyranitar; line NEXT
// is `|turn|1`.

/** The writer's unplayed fallbacks of the short log `|turn|1` and `lines`, by event, line after
 * NEXT and detail. */
const details = (...lines: string[]) =>
  writeScript(gen5ScriptOf('|turn|1', ...lines), NUMBERS).fallbacks.flatMap((one) =>
    one.kind === 'unplayed' ? [`${one.event} ${String(one.line - NEXT)} ${one.detail}`] : [],
  )

const WAITS = 'Black 2 does not play this yet'

describe('the cause of an action that waits whole', () => {
  it('names several hits for a Pokémon’s Bullet Seed that hits three times', () => {
    const lines = [
      '|move|p1a: Dugtrio|Bullet Seed|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|90/100',
      '|-damage|p2a: Tyranitar|80/100',
      '|-damage|p2a: Tyranitar|70/100',
      '|-hitcount|p2a: Tyranitar|3',
    ]
    expect(details(...lines)).toEqual(
      ['move 1', 'damage 2', 'damage 3', 'damage 4'].map((at) => `${at} ${WAITS}: several hits`),
    )
  })

  it('names a called move for the Recover that Copycat calls', () => {
    const lines = [
      '|move|p1a: Dugtrio|Copycat|p1a: Dugtrio',
      '|move|p1a: Dugtrio|Recover|p1a: Dugtrio|[from]move: Copycat',
      '|-heal|p1a: Dugtrio|100/100',
    ]
    expect(details(...lines)).toEqual([
      `move 2 ${WAITS}: a called move`,
      `heal 3 ${WAITS}: a called move`,
    ])
  })

  it('names a charge turn for a Solar Beam that charges with no sun and fires next turn', () => {
    const lines = [
      '|move|p2a: Tyranitar|Solar Beam||[still]',
      '|-prepare|p2a: Tyranitar|Solar Beam',
    ]
    expect(details(...lines)).toEqual([
      `move 1 ${WAITS}: a charge turn`,
      `prepare 2 ${WAITS}: a charge turn`,
    ])
  })

  it('names a look alone for an -anim line with no charge before it', () => {
    const lines = [
      '|move|p2a: Tyranitar|Solar Beam||[still]',
      '|-anim|p2a: Tyranitar|Solar Beam|p1a: Dugtrio',
    ]
    expect(details(...lines)).toEqual([
      `move 1 ${WAITS}: a look alone`,
      `anim 2 ${WAITS}: a look alone`,
    ])
  })
})

describe('the cause of an event that no module writes', () => {
  it('names no sequence for Frisk’s -item line after a switch-in', () => {
    const lines = [
      '|switch|p1a: Gengar|Gengar, M|100/100',
      '|-item|p2a: Tyranitar|Leftovers|[from] ability: Frisk|[of] p1a: Gengar',
    ]
    expect(details(...lines)).toEqual([`item 2 ${WAITS}: no sequence`])
  })
})

// The census keys each event of an action that waits whole by the action's opening move
// (scripts/gen5-census-effect.ts), and reads which causes those are from fallbacks.ts.
describe('the causes of an action that waits whole', () => {
  it('are the four that hold an action, and no cause of a lone event', () => {
    expect(UNPLAYED_CAUSES.filter(isHeldCause)).toEqual([
      'several hits',
      'a called move',
      'a charge turn',
      'a look alone',
    ])
  })
})
