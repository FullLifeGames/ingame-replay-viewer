import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../build'
import { doublesLogOf } from '../testing'

// Since Gen 7 a Dark Pokémon is immune to a status move that Prankster raised (#228). The game
// tells it in the ability's step, so the event is marked.
describe('an immunity that Prankster caused', () => {
  const COTTON = '|move|p1a: Dugtrio|Cotton Spore|p2a: Tyranitar|[spread] p2a,p2b'
  /** The immunity's event, with the near side's Dugtrio renamed to `mover`. */
  const immuneOf = (gen: number, lines: readonly string[], mover = 'Whimsicott') => {
    const log = doublesLogOf(...lines)
      .replace('|gen|5', `|gen|${String(gen)}`)
      .replaceAll('Dugtrio', mover)
    return buildBattleScript(log).events.find((event) => event.kind === 'immune')
  }

  it('is marked for a status move at a Dark foe', () => {
    const lines = [COTTON, '|-immune|p2a: Tyranitar']
    expect(immuneOf(7, lines)).toHaveProperty('prankster', true)
  })

  const WAVE = '|move|p1a: Dugtrio|Thunder Wave|p2a: Tyranitar'
  const IMMUNE = '|-immune|p2a: Tyranitar'

  it('is not marked for a mover whose species cannot have Prankster', () => {
    expect(immuneOf(7, [WAVE, IMMUNE], 'Mew')).not.toHaveProperty('prankster')
  })

  it('is not marked for a mover whose ability is known to be another', () => {
    const lines = ['|-ability|p1a: Dugtrio|Infiltrator', WAVE, IMMUNE]
    expect(immuneOf(7, lines)).not.toHaveProperty('prankster')
  })

  it('is marked for a mover known to have taken Prankster', () => {
    const lines = ['|-ability|p1a: Dugtrio|Prankster', WAVE, IMMUNE]
    expect(immuneOf(7, lines, 'Mew')).toHaveProperty('prankster', true)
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
    expect(immuneOf(gen, lines)).not.toHaveProperty('prankster')
  })
})
