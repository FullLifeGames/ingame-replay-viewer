import { describe, expect, it } from 'vitest'

import { GEN5_CHARGE_LINES as LINES } from './charge-lines.ts'
import { chargeLook, hide, moveMsg, releaseLook, show } from './charge-testing.ts'
import { cmd } from './effect-testing.ts'
import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { doublePlayed, said } from './hit-item-testing.ts'
import { GEN5_LINES } from './lines.ts'

// Sky Drop (#225) in the invented double: Skarmory (mon ID 41, position 2) beside Dugtrio
// takes up Tyranitar (10, position 0) or Zapdos (11, position 3). The logs are @pkmn/sim's.
const [SKARMORY, TYRANITAR, ZAPDOS] = [41, 10, 11]
const caught = (target: string) => [
  '|move|p1b: Skarmory|Sky Drop||[still]',
  `|-prepare|p1b: Skarmory|Sky Drop|${target}`,
]
const releaseAt = (target: string, tags = '') =>
  `|move|p1b: Skarmory|Sky Drop|${target}|[from] lockedmove${tags}`
const freed = (monId: number) => [show(monId), said(LINES.freedFromSkyDrop, monId)]

/** What the lines after the catch of `target` write, with the lines after it unplayed. */
function after(target: string, ...lines: string[]) {
  const from = doublePlayed(...caught(target), '|turn|2')
  const { commands, unplayed, lines: shown } = doublePlayed(...caught(target), '|turn|2', ...lines)
  return { commands: commands.slice(from.commands.length), unplayed, shown }
}

describe('Sky Drop’s first turn', () => {
  it('takes its target from -prepare, and hides both', () => {
    const { commands, unplayed } = doublePlayed(...caught('p2b: Zapdos'))
    expect(commands).toEqual([
      moveMsg(SKARMORY, 'Sky Drop'),
      said(LINES.tookIntoSky, SKARMORY, ZAPDOS),
      chargeLook(2, 3, 'Sky Drop'),
      hide(SKARMORY),
      hide(ZAPDOS),
    ])
    expect(unplayed).toEqual([])
  })

  // Scenes: aimed at the ally, and at a foe behind Protect; the log writes no -prepare.
  it('hides nobody when it catches nobody', () => {
    const failed = doublePlayed(
      '|move|p1b: Skarmory|Sky Drop||[still]',
      '|-fail|p1b: Skarmory',
    ).commands
    expect(failed).toEqual([moveMsg(SKARMORY, 'Sky Drop'), said(GEN5_LINES.failed)])
    const blocked = doublePlayed(
      '|move|p1b: Skarmory|Sky Drop|p2a: Tyranitar',
      '|-activate|p2a: Tyranitar|move: Protect',
    ).commands
    expect(blocked.map(({ command }) => command)).toEqual(['SC_MOVE_MSG', 'SC_MSG_SET'])
  })
})

// ServerControl_CheckChargeTurn runs HandlerSkyDropRelease before the hit: the target shows and is
// freed, then the look and the hit, and ServerControl_Fight shows the user.
describe('Sky Drop’s release', () => {
  it('frees its target before the hit, and shows the log’s end in its block', () => {
    const { commands, unplayed, shown } = after(
      'p2a: Tyranitar',
      releaseAt('p2a: Tyranitar'),
      '|-damage|p2a: Tyranitar|87/100',
      '|-end|p2a: Tyranitar|Sky Drop',
    )
    expect(commands).toEqual([
      moveMsg(SKARMORY, 'Sky Drop'),
      ...freed(TYRANITAR),
      releaseLook(2, 0, 'Sky Drop'),
      cmd('SC_OP_SUBTRACT_HP', TYRANITAR, 13),
      expect.objectContaining({ command: 'SC_DAMAGE_PLURAL' }),
      show(SKARMORY),
    ])
    expect(shown.slice(-3)).toEqual([3, 4, 5])
    expect(unplayed).toEqual([])
  })

  it('frees a Flying type, which it does not affect', () => {
    const { commands, unplayed } = after(
      'p2b: Zapdos',
      releaseAt('p2b: Zapdos'),
      '|-immune|p2b: Zapdos',
      '|-end|p2b: Zapdos|Sky Drop',
    )
    expect(commands).toEqual([
      moveMsg(SKARMORY, 'Sky Drop'),
      ...freed(ZAPDOS),
      said(GEN5_LINES.doesNotAffect, ZAPDOS),
      show(SKARMORY),
    ])
    expect(unplayed).toEqual([])
  })

  it('frees a target that it misses, whose end the log leaves out', () => {
    const { commands } = after(
      'p2a: Tyranitar',
      releaseAt('p2a: Tyranitar', '|[miss]'),
      '|-miss|p1b: Skarmory|p2a: Tyranitar',
    )
    expect(commands).toEqual([
      moveMsg(SKARMORY, 'Sky Drop'),
      ...freed(TYRANITAR),
      said(GEN5_LINES.avoided, TYRANITAR),
      show(SKARMORY),
    ])
  })

  // HandlerSkyDropCheckFail stops the move before the charge's release: the target fell already.
  it('fails and shows its user where its target fainted', () => {
    const { commands, unplayed } = after(
      'p2a: Tyranitar',
      '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|0 fnt',
      '|faint|p2a: Tyranitar',
      '|move|p1b: Skarmory|Sky Drop||[from] lockedmove|[still]',
      '|-fail|p1b: Skarmory',
    )
    expect(commands.slice(-3)).toEqual([
      moveMsg(SKARMORY, 'Sky Drop'),
      said(GEN5_LINES.failed),
      show(SKARMORY),
    ])
    expect(commands).not.toContainEqual(show(TYRANITAR))
    expect(unplayed).toEqual([])
  })
})

// ServerControl_SkyDropCheckRelease, from ServerControl_ClearMonDependentEffects as the user
// leaves the field, and from ServerControl_Fight as it cannot act.
describe('a hold that breaks', () => {
  const FELL = [
    '|move|p2b: Zapdos|Thunder|p1b: Skarmory',
    '|-damage|p1b: Skarmory|0 fnt',
    '|faint|p1b: Skarmory',
    '|-end|p2a: Tyranitar|Sky Drop|[interrupt]',
  ]

  it('frees the target after the faint of its user, once', () => {
    const { commands, unplayed, shown } = after('p2a: Tyranitar', ...FELL)
    expect(commands.slice(-4)).toEqual([
      said(GEN5_LINES.fainted, SKARMORY),
      cmd('SC_FAINT', SKARMORY),
      ...freed(TYRANITAR),
    ])
    expect(shown).toContain(6)
    expect(unplayed).toEqual([])
  })

  it('shows the user, then the target, where the user is fully paralysed', () => {
    const { commands } = after(
      'p2a: Tyranitar',
      '|-status|p1b: Skarmory|par',
      '|cant|p1b: Skarmory|par',
    )
    expect(commands.slice(-3)).toEqual([show(SKARMORY), ...freed(TYRANITAR)])
  })

  // BattleHandler_GravityCheck shows each Pokémon in the air and says its line.
  it('brings both down at Gravity, each with its line', () => {
    const { commands, unplayed } = after(
      'p2a: Tyranitar',
      '|move|p1a: Dugtrio|Gravity|p1a: Dugtrio',
      '|-fieldstart|move: Gravity',
      '|-end|p2a: Tyranitar|Sky Drop|[interrupt]',
      '|-activate|p1b: Skarmory|move: Gravity',
    )
    expect(commands.slice(-5)).toEqual([
      said(GEN5_EFFECT_LINES.gravitySet),
      show(TYRANITAR),
      said(LINES.grounded, TYRANITAR),
      show(SKARMORY),
      said(LINES.grounded, SKARMORY),
    ])
    expect(unplayed).toEqual([])
  })

  it('frees the target of a user that is called back', () => {
    const { commands } = after(
      'p2a: Tyranitar',
      '|switch|p1b: Gengar|Gengar, M|100/100',
      '|-end|p2a: Tyranitar|Sky Drop|[interrupt]',
    )
    const at = commands.findIndex(({ command }) => command === 'SC_RECALL')
    expect(commands.slice(at + 1, at + 4)).toEqual([
      ...freed(TYRANITAR),
      cmd('SC_OP_CLEAR_FOR_SWITCH', SKARMORY),
    ])
  })

  // Through No Guard, Tyranitar takes up Skarmory, which holds Zapdos: the log says nothing of
  // Zapdos, whose holder loses its release.
  it('frees the target of a user that is taken up itself', () => {
    const { commands } = after(
      'p2b: Zapdos',
      '|move|p2a: Tyranitar|Sky Drop||[still]',
      '|-prepare|p2a: Tyranitar|Sky Drop|p1b: Skarmory',
    )
    expect(commands.slice(-4)).toEqual([hide(TYRANITAR), hide(SKARMORY), ...freed(ZAPDOS)])
  })
})

// HandlerSmackDown does nothing for a Pokémon in a Sky Drop, the one that holds and the one held,
// and the log keeps the drop (#225).
describe('Smack Down on a Sky Drop', () => {
  const release = [
    releaseAt('p2b: Zapdos'),
    '|-damage|p2b: Zapdos|50/100',
    '|-end|p2b: Zapdos|Sky Drop',
  ]
  const visible = (commands: readonly { command: string }[]) =>
    commands.filter(({ command }) => command === 'SC_SET_MON_VISIBLE')

  it('leaves its holder up, and the release plays as before', () => {
    const { commands } = after(
      'p2b: Zapdos',
      '|move|p2a: Tyranitar|Smack Down|p1b: Skarmory',
      '|-damage|p1b: Skarmory|80/100',
      '|-start|p1b: Skarmory|Smack Down',
      ...release,
    )
    const plain = after('p2b: Zapdos', ...release).commands
    expect(commands.slice(-plain.length)).toEqual(plain)
    const before = commands.slice(0, -plain.length)
    expect(visible(before)).toEqual([])
    expect(before).not.toContainEqual(said(LINES.freedFromSkyDrop, ZAPDOS))
  })

  it('leaves the held one in the air, one that used Fly earlier too', () => {
    const flown = [
      '|move|p2a: Tyranitar|Fly||[still]',
      '|-prepare|p2a: Tyranitar|Fly',
      '|turn|2',
      '|move|p2a: Tyranitar|Fly|p1a: Dugtrio|[from] lockedmove',
      '|-damage|p1a: Dugtrio|60/100',
      '|turn|3',
      ...caught('p2a: Tyranitar'),
      '|turn|4',
    ]
    const smack = [
      '|move|p2b: Zapdos|Smack Down|p2a: Tyranitar',
      '|-start|p2a: Tyranitar|Smack Down',
    ]
    const own = doublePlayed(...flown).commands.length
    const { commands } = doublePlayed(...flown, ...smack)
    expect(visible(commands.slice(own))).toEqual([])
  })
})
