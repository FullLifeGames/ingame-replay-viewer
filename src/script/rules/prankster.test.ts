import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../build'
import { doublesLogOf } from '../testing'

// Since Gen 7 a Dark Pokémon is immune to a status move that Prankster raised (#228). The game
// tells it in the ability's step, so the event is marked.
describe('an immunity that Prankster caused', () => {
  const COTTON = '|move|p1a: Dugtrio|Cotton Spore|p2a: Tyranitar|[spread] p2a,p2b'
  const immuneOf = (gen: number, ...lines: string[]) => {
    const log = doublesLogOf(...lines).replace('|gen|5', `|gen|${String(gen)}`)
    return buildBattleScript(log).events.find((event) => event.kind === 'immune')
  }

  it('is marked for a status move at a Dark foe', () => {
    expect(immuneOf(7, COTTON, '|-immune|p2a: Tyranitar')).toHaveProperty('prankster', true)
  })

  it.each([
    ['in Gen 6', 6, [COTTON, '|-immune|p2a: Tyranitar']],
    [
      'for a damaging move',
      7,
      ['|move|p1a: Dugtrio|Crunch|p2a: Tyranitar', '|-immune|p2a: Tyranitar'],
    ],
    [
      'from an ally',
      7,
      ['|move|p2b: Zapdos|Cotton Spore|p2a: Tyranitar', '|-immune|p2a: Tyranitar'],
    ],
    [
      'for a type that is not Dark',
      7,
      ['|move|p1a: Dugtrio|Thunder Wave|p2b: Zapdos', '|-immune|p2b: Zapdos'],
    ],
    [
      'for an immunity the line explains',
      7,
      [COTTON, '|-immune|p2a: Tyranitar|[from] ability: Overcoat'],
    ],
  ])('is not marked %s', (_name, gen, lines) => {
    expect(immuneOf(gen, ...lines)).not.toHaveProperty('prankster')
  })
})
