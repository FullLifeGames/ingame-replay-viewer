import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../build'

// Scene: two Tyranitar of one team stand side by side and an Earthquake fells both. The client
// empties each place before the rule reads its `|faint|` line, and a name alone would pick the
// first Tyranitar for both (#225).
const LOG = [
  '|gametype|doubles',
  '|player|p1|Ines|1|',
  '|player|p2|Oskar|2|',
  '|gen|5',
  '|tier|[Gen 5] Doubles Custom Game',
  '|start',
  '|switch|p1a: Tyranitar|Tyranitar, M|100/100',
  '|switch|p1b: Tyranitar|Tyranitar, F|100/100',
  '|switch|p2a: Garchomp|Garchomp, M|100/100',
  '|switch|p2b: Skarmory|Skarmory, M|100/100',
  '|turn|1',
  '|',
  '|move|p2a: Garchomp|Earthquake|p1b: Tyranitar|[spread] p1a,p1b',
  '|-immune|p2b: Skarmory',
  '|-damage|p1a: Tyranitar|0 fnt',
  '|-damage|p1b: Tyranitar|0 fnt',
  '|faint|p1a: Tyranitar',
  '|faint|p1b: Tyranitar',
  '|',
  '|upkeep',
]

describe('the faint of one of two alike side by side', () => {
  it('names the Pokémon that stood in the place the line names', () => {
    const { events } = buildBattleScript(LOG.join('\n'))
    const who = (kind: 'damage' | 'faint') =>
      events.flatMap((event) => (event.kind === kind ? [event.who] : []))
    expect(who('faint')).toEqual(who('damage'))
    expect(who('faint').map(({ index, position }) => [index, position])).toEqual([
      [0, 'left'],
      [1, 'right'],
    ])
  })
})
