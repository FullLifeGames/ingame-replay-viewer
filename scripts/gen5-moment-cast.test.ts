import { describe, expect, it } from 'vitest'

import { uncast } from './gen5-moment-cast'

// Scene: a hand scene's cast is checked against @pkmn's Gen 5 data, so a scene never shows a
// Pokémon with a move or an ability it cannot have there.
describe('uncast', () => {
  it('passes the moves and abilities each Pokémon has in Gen 5', async () => {
    const lines = [
      '|move|p1a: Dragonite|Surf|p2a: Gastrodon',
      '|-ability|p2a: Gastrodon|Storm Drain|boost',
      '|-start|p2a: Heatran|ability: Flash Fire',
      '|-heal|p1a: Lanturn|100/100|[from] ability: Volt Absorb|[of] p2a: Starmie',
    ]
    expect(await uncast(lines)).toEqual([])
  })

  it('names a move or an ability a Pokémon cannot have in Gen 5', async () => {
    const lines = [
      '|move|p1a: Breloom|Trick|p2a: Muk',
      '|-activate|p2a: Muk|ability: Storm Drain',
      '|move|p1a: Dragonite|Moonblast|p2a: Muk',
    ]
    expect(await uncast(lines)).toEqual(['Breloom Trick', 'Muk Storm Drain', 'Dragonite Moonblast'])
  })

  // A status by an ability names its holder by `[of]`; a heal names there the Pokémon whose move
  // it took in, so its ability stays the first Pokémon's.
  it('gives the ability of a status to the Pokémon that its `[of]` names', async () => {
    const status = '|-status|p1a: Conkeldurr|brn|[from] ability: Flame Body|[of] p2a: Volcarona'
    expect(await uncast([status])).toEqual([])
    const wrong = '|-status|p2a: Volcarona|par|[from] ability: Static|[of] p1a: Conkeldurr'
    expect(await uncast([wrong])).toEqual(['Conkeldurr Static'])
  })
})
