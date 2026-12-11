import { describe, expect, it } from 'vitest'

import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { cmd, constant, effectScript, effectWrites, NEAR, writtenAt } from './effect-testing.ts'
import { GEN5_LINES, lineId } from './lines.ts'
import { gen5Move } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import { SUBSTITUTE_SEQUENCES, substituteShows } from './substitute.ts'

// The invented battle of REPLAY_NUMBERS: Dugtrio, mon ID 40 at position 0, against Tyranitar.
// Line 0 is the first line after `|turn|1`. The scenes take their lines from
// smogtours-gen5ou-862240, where Breloom makes a Substitute in turn 2 and U-turn breaks it in turn
// 3.
const DUGTRIO = NEAR.firstMonId

const set = (line: keyof typeof GEN5_EFFECT_LINES, ...args: number[]): ServerCommand => ({
  command: 'SC_MSG_SET',
  message: lineId(NUMBERS.text, GEN5_EFFECT_LINES[line]),
  args,
})
const std = (line: keyof typeof GEN5_LINES): ServerCommand => ({
  command: 'SC_MSG_STD',
  message: lineId(NUMBERS.text, GEN5_LINES[line]),
  args: [],
})
const writes = (...lines: string[]) => effectWrites(SUBSTITUTE_SEQUENCES, ...lines)

const START = [
  '|move|p1a: Dugtrio|Substitute|p1a: Dugtrio',
  '|-start|p1a: Dugtrio|Substitute',
  '|-damage|p1a: Dugtrio|75/100',
]

// Scene: the log puts the Substitute's start before its HP drop, the game the drop first
// (ServerControl_Substitute, D10): the start writes the whole sequence and shows the drop's line.
describe("a Substitute's start", () => {
  it('takes the HP with its gauge, makes the doll with its cost, then shows the line', () => {
    const all = writes(...START)
    expect(writtenAt(all, 1)).toEqual([
      cmd('SC_OP_SUBTRACT_HP', DUGTRIO, 25),
      cmd('SC_UPDATE_HP_GAUGE', DUGTRIO),
      cmd('SC_OP_CREATE_SUBSTITUTE', DUGTRIO, 25),
      cmd('SC_SUBSTITUTE_CREATE', NEAR.pos),
      set('substitute', DUGTRIO),
    ])
    // The drop is the start's: no hit plays for it, and its HP is in the game already.
    expect(writtenAt(all, 2)).toEqual([])
  })

  it("shows the HP drop's line besides its own, and nothing for other lines", () => {
    const { events } = effectScript(...START)
    const at = events.findIndex((event) => event.kind === 'effectStart')
    const drop = events[at + 1]
    expect(substituteShows(events, at)).toEqual([drop?.line])
    expect(substituteShows(events, at + 1)).toEqual([])
  })

  it('writes nothing without its HP drop, for another effect, or in silence', () => {
    const all = writes(
      '|-start|p1a: Dugtrio|Substitute',
      '|-damage|p1a: Dugtrio|100/100',
      '|-start|p1a: Dugtrio|Substitute',
      '|-start|p1a: Dugtrio|confusion',
      '|-start|p1a: Dugtrio|Substitute|[silent]',
      '|-end|p1a: Dugtrio|Substitute|[silent]',
    )
    expect([0, 2, 3, 4, 5].map((at) => writtenAt(all, at))).toEqual(Array(5).fill(undefined))
  })
})

/** ServerControl_DamageSubstitute's start: the hit's effect with the effectiveness and the move,
 * and the doll's line. */
const hit = (effectiveness: string, move: string) => [
  cmd('SC_DAMAGE_EFFECT', DUGTRIO, constant(effectiveness), gen5Move(move)),
  set('substituteHit', DUGTRIO),
]

describe('a hit on the Substitute', () => {
  it('shows the hit, its line and the critical line, and the doll stays', () => {
    const all = writes(
      ...START,
      '|move|p2a: Tyranitar|Crunch|p1a: Dugtrio',
      '|-crit|p1a: Dugtrio',
      '|-activate|p1a: Dugtrio|move: Substitute|[damage]',
    )
    expect(writtenAt(all, 5)).toEqual([
      ...hit('TYPE_EFFECTIVENESS_NORMAL', 'Crunch'),
      std('critical'),
    ])
  })

  it('shows the hit and its lines, then the faded line, and takes the doll away', () => {
    const all = writes(
      ...START,
      '|move|p2a: Tyranitar|U-turn|p1a: Dugtrio',
      '|-end|p1a: Dugtrio|Substitute',
    )
    expect(writtenAt(all, 4)).toEqual([
      ...hit('TYPE_EFFECTIVENESS_NORMAL', 'U-turn'),
      set('substituteFaded', DUGTRIO),
      cmd('SC_OP_DELETE_SUBSTITUTE', DUGTRIO),
      cmd('SC_SUBSTITUTE_DELETE', NEAR.pos),
    ])
  })

  it('gives the hit the effectiveness the log names, with its line', () => {
    const all = writes(
      ...START,
      '|move|p2a: Tyranitar|Crunch|p1a: Dugtrio',
      '|-resisted|p1a: Dugtrio',
      '|-activate|p1a: Dugtrio|move: Substitute|[damage]',
      '|move|p2a: Tyranitar|Surf|p1a: Dugtrio',
      '|-supereffective|p1a: Dugtrio',
      '|-activate|p1a: Dugtrio|move: Substitute|[damage]',
    )
    expect(writtenAt(all, 5)).toEqual([
      ...hit('TYPE_EFFECTIVENESS_HALF', 'Crunch'),
      std('notVeryEffective'),
    ])
    expect(writtenAt(all, 8)).toEqual([
      ...hit('TYPE_EFFECTIVENESS_DOUBLE', 'Surf'),
      std('superEffective'),
    ])
  })

  // Scene: Dugtrio (Ground) transforms into Tyranitar (Rock and Dark) and makes a doll; a Fighting
  // move hits it. Transform copies the types (#195), so the factor is four, not Ground's one.
  it("reads a Transform's types for the doll's degree", () => {
    const all = writes(
      '|move|p1a: Dugtrio|Transform|p2a: Tyranitar',
      '|-transform|p1a: Dugtrio|p2a: Tyranitar',
      ...START,
      '|move|p2a: Tyranitar|Close Combat|p1a: Dugtrio',
      '|-supereffective|p1a: Dugtrio',
      '|-activate|p1a: Dugtrio|move: Substitute|[damage]',
    )
    expect(writtenAt(all, 7)?.[0]).toEqual(
      cmd(
        'SC_DAMAGE_EFFECT',
        DUGTRIO,
        constant('TYPE_EFFECTIVENESS_QUADRUPLE'),
        gen5Move('Close Combat'),
      ),
    )
  })

  // Scene: Dugtrio transforms into Tyranitar (Rock and Dark), makes a doll, and transforms into
  // Skarmory (Steel and Flying); Fighting is neutral on the last types, not four times.
  it('reads the types of the last Transform', () => {
    const all = writes(
      '|move|p1a: Dugtrio|Transform|p2a: Tyranitar',
      '|-transform|p1a: Dugtrio|p2a: Tyranitar',
      '|switch|p2a: Skarmory|Skarmory, M|100/100',
      '|move|p1a: Dugtrio|Transform|p2a: Skarmory',
      '|-transform|p1a: Dugtrio|p2a: Skarmory',
      ...START,
      '|move|p2a: Skarmory|Close Combat|p1a: Dugtrio',
      '|-activate|p1a: Dugtrio|move: Substitute|[damage]',
    )
    expect(writtenAt(all, 9)?.[0]).toEqual(
      cmd(
        'SC_DAMAGE_EFFECT',
        DUGTRIO,
        constant('TYPE_EFFECTIVENESS_NORMAL'),
        gen5Move('Close Combat'),
      ),
    )
  })

  // Scene: the log says super effective or resisted, not by how much; @pkmn's Gen 5 type chart
  // over the move's type and the holder's written forme gives the factor (plan D8). Ferrothorn,
  // Steel and Grass, comes in as mon ID 41.
  it.each([
    ['Flare Blitz', '-supereffective', 'TYPE_EFFECTIVENESS_QUADRUPLE'],
    ['Giga Drain', '-resisted', 'TYPE_EFFECTIVENESS_QUARTER'],
  ])("%s on Ferrothorn's doll goes by the type chart", (move, logged, degree) => {
    const all = writes(
      '|switch|p1a: Ferrothorn|Ferrothorn, M|100/100',
      '|move|p1a: Ferrothorn|Substitute|p1a: Ferrothorn',
      '|-start|p1a: Ferrothorn|Substitute',
      '|-damage|p1a: Ferrothorn|75/100',
      `|move|p2a: Tyranitar|${move}|p1a: Ferrothorn`,
      `|${logged}|p1a: Ferrothorn`,
      '|-activate|p1a: Ferrothorn|move: Substitute|[damage]',
    )
    expect(writtenAt(all, 6)?.[0]).toEqual(
      cmd('SC_DAMAGE_EFFECT', DUGTRIO + 1, constant(degree), gen5Move(move)),
    )
  })

  // Scene: HandlerHiddenPowerType gives Hidden Power its type in battle, which no chart over
  // @pkmn's Normal can tell: on Aggron, Steel and Rock, Normal would read as a quarter, and the
  // hit keeps the log's degree.
  it("Hidden Power keeps the log's degree", () => {
    const all = writes(
      '|switch|p1a: Aggron|Aggron, M|100/100',
      '|move|p1a: Aggron|Substitute|p1a: Aggron',
      '|-start|p1a: Aggron|Substitute',
      '|-damage|p1a: Aggron|75/100',
      '|move|p2a: Tyranitar|Hidden Power|p1a: Aggron',
      '|-resisted|p1a: Aggron',
      '|-activate|p1a: Aggron|move: Substitute|[damage]',
    )
    expect(writtenAt(all, 6)?.[0]).toEqual(
      cmd(
        'SC_DAMAGE_EFFECT',
        DUGTRIO + 1,
        constant('TYPE_EFFECTIVENESS_HALF'),
        gen5Move('Hidden Power'),
      ),
    )
  })

  // Scene: the battle changes the holder's types before the hit (#159): Soak through
  // BattleHandler_ChangeType, Reflect Type with its target's, and Roost, whose user is no Flying
  // type until the turn ends (splitTypeCore). The log names the direction alone, so a holder that
  // stays weak shows the change in the degree.
  const doll = (name: string) => [
    `|switch|p1a: ${name}|${name}, M|100/100`,
    `|-start|p1a: ${name}|Substitute`,
    `|-damage|p1a: ${name}|75/100`,
  ]
  const struck = (name: string, move: string) => [
    `|move|p2a: Golem|${move}|p1a: ${name}`,
    `|-supereffective|p1a: ${name}`,
    `|-activate|p1a: ${name}|move: Substitute|[damage]`,
  ]
  const ROOST = [
    '|move|p1a: Dragonite|Roost|p1a: Dragonite',
    '|-heal|p1a: Dragonite|100/100',
    '|-singleturn|p1a: Dragonite|move: Roost',
  ]
  const GYARADOS = { name: 'Gyarados', move: 'Thunderbolt' }
  const DRAGONITE = { name: 'Dragonite', move: 'Ice Beam' }
  const SOAKED = '|-start|p1a: Gyarados|typechange|Water'
  it.each([
    { after: 'Soak', ...GYARADOS, changes: [SOAKED], degree: 'DOUBLE' },
    {
      after: 'Soak and a switch',
      ...GYARADOS,
      changes: [SOAKED, '|switch|p1a: Dugtrio|Dugtrio, M|100/100', ...doll('Gyarados')],
      degree: 'QUADRUPLE',
    },
    {
      after: 'a change to a type Gen 5 lacks',
      ...GYARADOS,
      changes: ['|-start|p1a: Gyarados|typechange|Fairy'],
      degree: 'DOUBLE',
    },
    {
      after: 'Reflect Type',
      name: 'Hippowdon',
      move: 'Surf',
      changes: ['|-start|p1a: Hippowdon|typechange|[from] move: Reflect Type|[of] p2a: Golem'],
      degree: 'QUADRUPLE',
    },
    { after: 'Roost', ...DRAGONITE, changes: ROOST, degree: 'DOUBLE' },
    {
      after: 'Roost a turn ago',
      ...DRAGONITE,
      changes: [...ROOST, '|turn|2'],
      degree: 'QUADRUPLE',
    },
    {
      after: 'a Roost that fails',
      ...DRAGONITE,
      changes: ['|move|p1a: Dragonite|Roost|p1a: Dragonite', '|-fail|p1a: Dragonite|heal'],
      degree: 'QUADRUPLE',
    },
  ])("after $after, $name's doll takes $move by its types then", (scene) => {
    const { name, move, changes, degree } = scene
    const all = writes(
      '|switch|p2a: Golem|Golem, M|100/100',
      ...doll(name),
      ...changes,
      ...struck(name, move),
    )
    const commands = writtenAt(all, 1 + 3 + changes.length + 2)
    expect(commands?.[0]?.args[1]).toBe(constant(`TYPE_EFFECTIVENESS_${degree}`))
  })

  it('writes nothing for an end or a hit with no move on the holder before it', () => {
    const all = writes(
      ...START,
      '|-end|p1a: Dugtrio|Substitute',
      '|move|p2a: Tyranitar|Swords Dance|p2a: Tyranitar',
      '|-activate|p1a: Dugtrio|move: Substitute|[damage]',
      '|-activate|p1a: Dugtrio|move: Protect',
    )
    expect([3, 5, 6].map((at) => writtenAt(all, at))).toEqual([undefined, undefined, undefined])
  })
})
