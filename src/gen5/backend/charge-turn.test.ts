import { describe, expect, it } from 'vitest'

import { GEN5_BAR_LINES } from './bar-lines.ts'
import { GEN5_CHARGE_LINES as LINES } from './charge-lines.ts'
import { chargeLook, hide, moveMsg, releaseLook, show } from './charge-testing.ts'
import { cmd, constant } from './effect-testing.ts'
import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { doublePlayed, said, singlePlayed } from './hit-item-testing.ts'
import { GEN5_LINES } from './lines.ts'
import { gen5Move } from './names.ts'

// The first turn of a two-turn move (#225), in the invented single of REPLAY_NUMBERS: Alice's
// Dugtrio, mon ID 40, stands at position 0, and Bob's Tyranitar, 10, at position 1. The order is
// ServerControl_StartChargeTurn's: the line, the look, then the user hidden where the move takes it
// out of sight.
const [DUGTRIO, TYRANITAR] = [40, 10]
const chargeOf = (move: string) => [
  `|move|p1a: Dugtrio|${move}||[still]`,
  `|-prepare|p1a: Dugtrio|${move}`,
]

describe('the first turn of a two-turn move', () => {
  it.each([
    ['Dig', LINES.burrowed],
    ['Fly', LINES.flewUp],
    ['Dive', LINES.hidUnderwater],
    ['Bounce', LINES.sprangUp],
    ['Shadow Force', LINES.vanished],
  ])('plays %s with its line and its look, and hides the user', (move, line) => {
    expect(singlePlayed(chargeOf(move))).toEqual({
      commands: [
        moveMsg(DUGTRIO, move),
        said(line, DUGTRIO),
        chargeLook(0, 1, move),
        hide(DUGTRIO),
      ],
      lines: [0, 1],
      unplayed: [],
    })
  })

  it.each([
    ['Razor Wind', LINES.whippedUp],
    ['Sky Attack', LINES.harshLight],
    ['Solar Beam', GEN5_EFFECT_LINES.absorbedLight],
    ['Freeze Shock', LINES.freezingLight],
    ['Ice Burn', LINES.freezingAir],
  ])('plays %s with its line and its look, the user in sight', (move, line) => {
    const { commands, unplayed } = singlePlayed(chargeOf(move))
    expect(commands).toEqual([moveMsg(DUGTRIO, move), said(line, DUGTRIO), chargeLook(0, 1, move)])
    expect(unplayed).toEqual([])
  })

  // HandlerSkullBash runs at BTL_EVENT_CHARGE_START_FIXED, after the look: its line, then its
  // raise.
  it('raises Skull Bash’s Defense after the look and the line', () => {
    const { commands, unplayed } = singlePlayed([
      ...chargeOf('Skull Bash'),
      '|-boost|p1a: Dugtrio|def|1',
    ])
    expect(commands.slice(0, 3)).toEqual([
      moveMsg(DUGTRIO, 'Skull Bash'),
      chargeLook(0, 1, 'Skull Bash'),
      said(LINES.tuckedHead, DUGTRIO),
    ])
    expect(commands[3]?.command).toBe('SC_OP_RAISE_STAT_STAGE')
    expect(commands[3]?.args.slice(0, 2)).toEqual([DUGTRIO, constant('BATTLEMON_DEFENSE_STAGE')])
    expect(unplayed).toEqual([])
  })

  it('shows the user as the move comes out a turn later', () => {
    const { commands, unplayed } = singlePlayed([
      ...chargeOf('Dig'),
      '|turn|2',
      '|move|p1a: Dugtrio|Dig|p2a: Tyranitar|[from] lockedmove',
      '|-damage|p2a: Tyranitar|40/100',
    ])
    expect(commands.slice(4)).toEqual([
      moveMsg(DUGTRIO, 'Dig'),
      releaseLook(0, 1, 'Dig'),
      cmd('SC_OP_SUBTRACT_HP', TYRANITAR, 60),
      expect.objectContaining({ command: 'SC_DAMAGE_PLURAL' }),
      show(DUGTRIO),
    ])
    expect(unplayed).toEqual([])
  })

  // The log names no target of the first turn. The game aims at the first one it collects.
  it('aims at the first foe that stands in a double', () => {
    const fly = ['|move|p1b: Skarmory|Fly||[still]', '|-prepare|p1b: Skarmory|Fly']
    expect(doublePlayed(...fly).commands).toContainEqual(chargeLook(2, 0, 'Fly'))
    const fell = [
      '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|0 fnt',
      '|faint|p2a: Tyranitar',
    ]
    expect(doublePlayed(...fell, ...fly).commands).toContainEqual(chargeLook(2, 3, 'Fly'))
  })

  it('aims at the place of a foe that fell when none stands', () => {
    const { commands, unplayed } = singlePlayed([
      '|-damage|p2a: Tyranitar|0 fnt|[from] psn',
      '|faint|p2a: Tyranitar',
      ...chargeOf('Dig'),
    ])
    expect(commands).toContainEqual(chargeLook(0, 1, 'Dig'))
    expect(unplayed).toEqual([])
  })
})

// Scene: a Power Herb spends the charge: the log ends the item between -prepare and -anim. The skip
// waits whole, and nobody is hidden.
describe('a charge that a Power Herb skips', () => {
  it('waits whole and hides nobody', () => {
    const { commands, unplayed } = singlePlayed([
      ...chargeOf('Fly'),
      '|-enditem|p1a: Dugtrio|Power Herb',
      '|-anim|p1a: Dugtrio|Fly|p2a: Tyranitar',
      '|-miss|p1a: Dugtrio|p2a: Tyranitar',
    ])
    expect(commands).toEqual([])
    expect(unplayed).toEqual([0, 1, 2, 3, 4])
  })
})

// Scenes: what breaks a charge. ServerControl_Fight clears the charge of a Pokémon that could not
// act and shows it; Gravity's check and Smack Down's handler show it through
// ServerControl_HideTurnCancel.
describe('a charge that breaks', () => {
  const up = [...chargeOf('Fly'), '|turn|2']

  it('shows a user that is fully paralysed', () => {
    const { commands } = singlePlayed([
      '|-status|p1a: Dugtrio|par',
      ...up,
      '|cant|p1a: Dugtrio|par',
    ])
    expect(commands.slice(-3)).toEqual([
      said(GEN5_EFFECT_LINES.fullyParalyzed, DUGTRIO),
      expect.objectContaining({ command: 'SC_EFFECT_BY_POS' }),
      show(DUGTRIO),
    ])
  })

  it('shows a user whose release Disable bars, after the line', () => {
    const { commands, unplayed } = singlePlayed([...up, '|cant|p1a: Dugtrio|Disable|Fly'])
    expect(commands.slice(-2)).toEqual([
      said(GEN5_BAR_LINES.disableStops, DUGTRIO, gen5Move('Fly')),
      show(DUGTRIO),
    ])
    expect(unplayed).toEqual([])
  })

  it('shows a user whose `cant` has no sequence of ours', () => {
    const { commands, unplayed } = singlePlayed([...up, '|cant|p1a: Dugtrio|nopp|Fly'])
    expect(commands.at(-1)).toEqual(show(DUGTRIO))
    expect(unplayed).toEqual([3])
  })

  it('shows a user that hits itself in its confusion', () => {
    const { commands } = singlePlayed([
      ...up,
      '|-activate|p1a: Dugtrio|confusion',
      '|-damage|p1a: Dugtrio|80/100|[from] confusion',
    ])
    expect(commands.at(-1)).toEqual(show(DUGTRIO))
  })

  it('shows a user that Gravity brings down, with its line', () => {
    const { commands, unplayed } = singlePlayed([
      ...up,
      '|move|p2a: Tyranitar|Gravity|p2a: Tyranitar',
      '|-fieldstart|move: Gravity',
      '|-activate|p1a: Dugtrio|move: Gravity',
    ])
    expect(commands.slice(-3)).toEqual([
      said(GEN5_EFFECT_LINES.gravitySet),
      show(DUGTRIO),
      said(LINES.grounded, DUGTRIO),
    ])
    expect(unplayed).toEqual([])
  })

  it('shows a user that Smack Down brings down', () => {
    const { commands } = singlePlayed([
      ...up,
      '|move|p2a: Tyranitar|Smack Down|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|80/100',
      '|-start|p1a: Dugtrio|Smack Down',
    ])
    expect(commands.at(-1)).toEqual(show(DUGTRIO))
  })

  // Under the ground, a Pokémon that No Guard's Smack Down or Gravity reaches stays there.
  it('leaves a user that is not in the air out of sight', () => {
    const under = [...chargeOf('Dig'), '|turn|2']
    const struck = singlePlayed([...under, '|-start|p1a: Dugtrio|Smack Down'])
    expect(struck.commands).not.toContainEqual(show(DUGTRIO))
    const grounded = singlePlayed([...under, '|-activate|p1a: Dugtrio|move: Gravity'])
    expect(grounded.commands.at(-1)).toEqual(said(LINES.grounded, DUGTRIO))
    expect(grounded.commands).not.toContainEqual(show(DUGTRIO))
  })

  it('shows nobody for a user that faints or never hid', () => {
    const faint = ['|-damage|p1a: Dugtrio|0 fnt|[from] psn', '|faint|p1a: Dugtrio']
    const fell = singlePlayed([...up, ...faint]).commands
    expect(fell.slice(-2)).toEqual([said(GEN5_LINES.fainted, DUGTRIO), cmd('SC_FAINT', DUGTRIO)])
    const beam = [...chargeOf('Solar Beam'), '|turn|2', '|cant|p1a: Dugtrio|flinch']
    expect(singlePlayed(beam).commands).not.toContainEqual(show(DUGTRIO))
  })
})
