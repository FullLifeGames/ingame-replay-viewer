import { describe, expect, it } from 'vitest'

import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { cmd, constant, NEAR, numberOf } from './effect-testing.ts'
import { said, singlePlayed } from './hit-item-testing.ts'
import { gen5Item } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import { simulated, writtenFor } from './sim-testing.ts'

// Scene: Flame Orb burns Dugtrio, mon ID 40 at position 0, at the turn's end (#202).
// HandlerFlameOrb is HandlerToxicOrb with a burn for good and a line of its own.
const DUGTRIO = NEAR.firstMonId
const { addEffects, conditionValues } = NUMBERS.effects

describe('a status by Flame Orb', () => {
  it('sets the burn, its icon and effect, then the handler line with the item', () => {
    const log = simulated(
      { moves: ['Swords Dance'], rest: { item: 'Flame Orb' } },
      { moves: ['Swords Dance'] },
      [[1, 1]],
    )
    const burn = constant('CONDITION_BURN')
    expect(writtenFor(log, '[from] item: Flame Orb')).toEqual([
      [
        cmd('SC_OP_SET_CONDITION', DUGTRIO, burn, conditionValues.permanent),
        cmd('SC_SET_GAUGE_STATUS', DUGTRIO, burn),
        cmd('SC_EFFECT_BY_POS', NEAR.pos, numberOf(addEffects, 'CONDITION_BURN')),
        said(GEN5_EFFECT_LINES.flameOrb, DUGTRIO, gen5Item('Flame Orb')),
      ],
    ])
  })

  it('plays after the Leftovers that the same turn end runs before it', () => {
    const { commands, unplayed } = singlePlayed([
      '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|60/100',
      '|',
      '|-heal|p2a: Tyranitar|66/100|[from] item: Leftovers',
      '|-status|p1a: Dugtrio|brn|[from] item: Flame Orb',
      '|upkeep',
    ])
    const names = commands.map(({ command }) => command)
    expect(names.slice(names.indexOf('SC_USE_HELD_ITEM'))).toEqual([
      'SC_USE_HELD_ITEM',
      'SC_EFFECT_BY_POS',
      'SC_OP_ADD_HP',
      'SC_UPDATE_HP_GAUGE',
      'SC_MSG_SET',
      'SC_OP_SET_CONDITION',
      'SC_SET_GAUGE_STATUS',
      'SC_EFFECT_BY_POS',
      'SC_MSG_SET',
    ])
    expect(unplayed).toEqual([])
  })
})
