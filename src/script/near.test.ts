// The battle script seen by either player (#176): the near one is player 1 unless the caller names
// player 2.

import { describe, expect, it } from 'vitest'

import { buildBattleScript } from './build'
import { DOUBLES_NEXT, DOUBLES_REPLAYS, doublesLogOf, eventsAt, REPLAYS } from './testing'

const OTHER: Readonly<Record<string, string>> = { near: 'far', far: 'near' }

/** `value` with the sides changed over: as a field's name, and as the value of `side`. */
function turned(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(turned)
  if (typeof value !== 'object' || value === null) return value
  return Object.fromEntries(
    Object.entries(value).map(([key, part]) => [
      OTHER[key] ?? key,
      key === 'side' ? OTHER[String(part)] : turned(part),
    ]),
  )
}

describe.each([...REPLAYS, ...DOUBLES_REPLAYS])('the battle script of $id', ({ log }) => {
  it('seen by player 2 has the sides changed over and nothing else', () => {
    expect(buildBattleScript(log, 'p2')).toEqual(turned(buildBattleScript(log)))
  })
})

const TYRANITAR = { side: 'near', index: 0, position: 'left' }
const ZAPDOS = { side: 'near', index: 1, position: 'right' }
const DUGTRIO = { side: 'far', index: 0, position: 'left' }
const SKARMORY = { side: 'far', index: 1, position: 'right' }

describe('a double of player 2', () => {
  const firstOf = (text: string) =>
    eventsAt(buildBattleScript(doublesLogOf(text), 'p2'), DOUBLES_NEXT)[0]

  it("has player 2's team on the near side, the first one on the left", () => {
    const { teams, events } = buildBattleScript(doublesLogOf(), 'p2')

    expect(teams.near.map(({ name }) => name)).toEqual(['Tyranitar', 'Zapdos'])
    expect(teams.far.map(({ name }) => name)).toEqual(['Dugtrio', 'Skarmory'])
    expect(events.filter(({ kind }) => kind === 'switchIn')).toMatchObject([
      { who: DUGTRIO },
      { who: SKARMORY },
      { who: TYRANITAR },
      { who: ZAPDOS },
    ])
  })

  it.each([
    ['|teamsize|p1|6', { side: 'far' }],
    ['|-sidestart|p2: Bob|Spikes', { side: 'near' }],
    ['|-sideend|p1: Alice|Reflect', { side: 'far' }],
    ['|swap|p2b: Zapdos|0', { who: ZAPDOS, ally: TYRANITAR }],
    [
      '|move|p2a: Tyranitar|Rock Slide|p1a: Dugtrio|[spread] p1a,p1b',
      { user: TYRANITAR, target: DUGTRIO, spread: [DUGTRIO, SKARMORY] },
    ],
    ['|win|Bob', { side: 'near', name: 'Bob' }],
  ])('names the sides of %j', (text, event) => {
    expect(firstOf(text)).toMatchObject(event)
  })
})
