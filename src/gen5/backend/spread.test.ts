import { describe, expect, it } from 'vitest'

import { unplayedDetail } from '../../script/details.ts'
import { DOUBLES_NEXT, doublesScriptOf } from '../../script/testing.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_DOUBLES_LINES as DOUBLES } from './doubles-lines.ts'
import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { type Gen5Line, GEN5_LINES, lineId } from './lines.ts'
import { writeScript } from './moves.ts'
import { gen5Move } from './names.ts'
import { buildGen5Replay } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// The invented double of replay.fixtures.ts: Alice's Dugtrio, mon ID 40, stands at position 1
// (her left) and Skarmory, 41, at position 2 (her right); Bob's Tyranitar, 10, at position 0 (his
// left) and Zapdos, 11, at position 3 (his right). Line `DOUBLES_NEXT` is `|turn|1`, and the
// scenes count their lines from 1 after it. Each scene is one the doubles test replay plays
// (gen5vgc2013-2715845058), on the invented Pokémon.
const DUGTRIO = { monId: 40, pos: 1 }
const SKARMORY = { monId: 41, pos: 2 }
const TYRANITAR = { monId: 10, pos: 0 }
const ZAPDOS = { monId: 11, pos: 3 }
const KINDS = NUMBERS.flow.damageKinds
const { posNone } = NUMBERS.battle

const said = (line: Gen5Line, ...args: number[]): ServerCommand => ({
  command: line.bank === 'set' ? 'SC_MSG_SET' : 'SC_MSG_STD',
  message: lineId(NUMBERS.text, line),
  args,
})
const moveMsg = (user: number, move: string): ServerCommand => ({
  command: 'SC_MOVE_MSG',
  args: [user, gen5Move(move)],
})
/** BattleMoveEffectState_SetTargets names no target position for a spread move. */
const spreadAnim = (user: number, move: string): ServerCommand => ({
  command: 'SC_MOVE_ANIM',
  args: [user, posNone, gen5Move(move), 0],
})
const plural = (kind: number, move: string, ...monIds: number[]): ServerCommand => ({
  command: 'SC_DAMAGE_PLURAL',
  args: [monIds.length, kind, gen5Move(move)],
  bytes: monIds,
})
const subtract = (monId: number, amount: number): ServerCommand => ({
  command: 'SC_OP_SUBTRACT_HP',
  args: [monId, amount],
})
const popup = (monId: number, ...commands: ServerCommand[]): ServerCommand[] => [
  { command: 'SC_ABILITY_POPUP_IN', args: [monId] },
  ...commands,
  { command: 'SC_ABILITY_POPUP_OUT', args: [monId] },
]

/** What each event of a short double after `|turn|1` writes, by its line counted from it. */
const writtenOf = (...lines: string[]) =>
  writeScript(doublesScriptOf('|turn|1', ...lines), NUMBERS)
    .actions.flat()
    .map((written) => ({ ...written, at: written.line - DOUBLES_NEXT }))

/** The commands of the event at line `at`, or undefined where none stands there. */
const at = (written: ReturnType<typeof writtenOf>, line: number) =>
  written.find((one) => one.at === line)?.commands

/** The unplayed events of the replay of a short double, by kind, line and cause. */
const unplayed = (...lines: string[]) =>
  buildGen5Replay(
    doublesScriptOf('|turn|1', ...lines),
    NUMBERS,
    'gen5doublesou-1',
  ).fallbacks.flatMap((one) =>
    one.kind === 'unplayed' ? [`${one.event} ${String(one.line - DOUBLES_NEXT)} ${one.cause}`] : [],
  )

// Scene: Politoed's Icy Wind hits Articuno and Mr. O'Neal and drops the speed of both (log lines
// 81-85). ServerControl_DamageAllTargets reserves the animation, and ServerControl_DamageListCore
// puts both HP drops, then one flash that names both (ServerDisplay_Damage); each drop follows
// at its own line.
describe('a spread move on both foes', () => {
  const lines = [
    '|move|p2a: Tyranitar|Icy Wind|p1a: Dugtrio|[spread] p1a,p1b',
    '|-damage|p1a: Dugtrio|90/100',
    '|-damage|p1b: Skarmory|80/100',
    '|-unboost|p1a: Dugtrio|spe|1',
    '|-unboost|p1b: Skarmory|spe|1',
  ]
  const written = writtenOf(...lines)

  it('sends the move line alone at the move', () => {
    expect(at(written, 1)).toEqual([moveMsg(TYRANITAR.monId, 'Icy Wind')])
  })

  it('plays the animation, both HP drops and one flash with both mon IDs at the first hit', () => {
    expect(at(written, 2)).toEqual([
      spreadAnim(TYRANITAR.pos, 'Icy Wind'),
      subtract(DUGTRIO.monId, 10),
      subtract(SKARMORY.monId, 20),
      plural(KINDS.plain, 'Icy Wind', DUGTRIO.monId, SKARMORY.monId),
    ])
    expect(at(written, 3)).toEqual([])
    expect(written.find((one) => one.at === 2)?.shows).toEqual([DOUBLES_NEXT + 3])
  })

  it('plays both drops at their own lines', () => {
    expect(at(written, 4)?.length).toBeGreaterThan(0)
    expect(at(written, 5)?.length).toBeGreaterThan(0)
    expect(unplayed(...lines)).toEqual([])
  })
})

// Scene: Kingdra's Muddy Water lands a critical hit on Articuno and is resisted by Mr. O'Neal (log
// lines 98-103). With more than one target ServerDisplay_EffectivenessMessageMulti and
// ServerDisplay_CriticalHitMessage name each Pokémon in a set line.
describe('the lines of a spread hit on two', () => {
  it('names the resisting one in the not-very-effective line and the other in the critical one', () => {
    const written = writtenOf(
      '|move|p2b: Zapdos|Muddy Water|p1b: Skarmory|[spread] p1a,p1b',
      '|-crit|p1a: Dugtrio',
      '|-resisted|p1b: Skarmory',
      '|-damage|p1a: Dugtrio|50/100',
      '|-damage|p1b: Skarmory|90/100',
    )
    expect(at(written, 4)).toEqual([
      spreadAnim(ZAPDOS.pos, 'Muddy Water'),
      subtract(DUGTRIO.monId, 50),
      subtract(SKARMORY.monId, 10),
      plural(KINDS.resisted, 'Muddy Water', DUGTRIO.monId, SKARMORY.monId),
      said(DOUBLES.notVeryEffectiveOn1, SKARMORY.monId),
      said(DOUBLES.criticalOn, DUGTRIO.monId),
    ])
  })

  it('names both in one super-effective line and flashes with the super kind', () => {
    const written = writtenOf(
      '|move|p2b: Zapdos|Muddy Water|p1b: Skarmory|[spread] p1a,p1b',
      '|-supereffective|p1a: Dugtrio',
      '|-supereffective|p1b: Skarmory',
      '|-damage|p1a: Dugtrio|50/100',
      '|-damage|p1b: Skarmory|60/100',
    )
    expect(at(written, 4)?.slice(3)).toEqual([
      plural(KINDS.super, 'Muddy Water', DUGTRIO.monId, SKARMORY.monId),
      said(DOUBLES.superEffectiveOn2, DUGTRIO.monId, SKARMORY.monId),
    ])
  })
})

// Scene: Articuno's Blizzard misses Politoed and hits Hydreigon alone (log lines 58-62).
// ServerControl_RemoveMissedTargets puts the avoided line before the reserved animation, and
// with one target left `multipleTargets` is false: the standard lines of a single hit follow.
describe('a spread move with one target missed', () => {
  const written = writtenOf(
    '|move|p1a: Dugtrio|Blizzard|p2a: Tyranitar|[spread] p2b',
    '|-miss|p1a: Dugtrio|p2a: Tyranitar',
    '|-supereffective|p2b: Zapdos',
    '|-damage|p2b: Zapdos|40/100',
  )

  it('plays the avoided line for the one it missed', () => {
    expect(at(written, 2)).toEqual([said(GEN5_LINES.avoided, TYRANITAR.monId)])
  })

  it('then the animation and the hit with the standard lines', () => {
    expect(at(written, 4)).toEqual([
      spreadAnim(DUGTRIO.pos, 'Blizzard'),
      subtract(ZAPDOS.monId, 60),
      plural(KINDS.super, 'Blizzard', ZAPDOS.monId),
      said(GEN5_LINES.superEffective),
    ])
  })
})

// Scene: Dugtrio's Earthquake does not affect Zapdos and hits Tyranitar alone.
// ServerControl_RemoveTypeImmuneTargets takes Zapdos out with the line that names it.
describe('a spread move that a type does not affect', () => {
  it('plays the line of the one it does not affect', () => {
    const written = writtenOf(
      '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar|[spread] p2a',
      '|-immune|p2b: Zapdos',
      '|-damage|p2a: Tyranitar|60/100',
    )
    expect(at(written, 2)).toEqual([said(GEN5_LINES.doesNotAffect, ZAPDOS.monId)])
  })
})

// Scene: a Discharge hits the user's ally and both foes and paralyses the ally (plan J4).
// ServerControl_DamageAllTargets runs the ally group's list first and the foes' after, each with
// its own flash and lines; the paralysis follows at its own line.
describe('a spread move on an ally and the foes', () => {
  const lines = [
    '|move|p1a: Dugtrio|Discharge|p2a: Tyranitar|[spread] p1b,p2a,p2b',
    '|-crit|p1b: Skarmory',
    '|-damage|p2a: Tyranitar|60/100',
    '|-damage|p1b: Skarmory|70/100',
    '|-damage|p2b: Zapdos|80/100',
    '|-status|p1b: Skarmory|par',
  ]
  const written = writtenOf(...lines)

  it('plays the ally group first, then the foe group, at the first hit', () => {
    expect(at(written, 3)).toEqual([
      spreadAnim(DUGTRIO.pos, 'Discharge'),
      subtract(SKARMORY.monId, 30),
      plural(KINDS.plain, 'Discharge', SKARMORY.monId),
      said(DOUBLES.criticalOn, SKARMORY.monId),
      subtract(TYRANITAR.monId, 40),
      subtract(ZAPDOS.monId, 20),
      plural(KINDS.plain, 'Discharge', TYRANITAR.monId, ZAPDOS.monId),
    ])
  })

  it("plays the ally's paralysis at its own line", () => {
    expect(at(written, 6)?.length).toBeGreaterThan(0)
    expect(unplayed(...lines)).toEqual([])
  })
})

// Scene: Kingdra's Muddy Water meets Jellicent's Water Absorb and hits Mr. O'Neal (log lines
// 126-129). ServerControl_RemoveNoEffectTargets takes Jellicent out with its pop-up and line
// before the reserved animation.
describe('a spread move that an ability takes in on one target', () => {
  it('plays the pop-up before the animation and the hit on the other', () => {
    const written = writtenOf(
      '|move|p2b: Zapdos|Muddy Water|p1b: Skarmory|[spread] p1b',
      '|-immune|p1a: Dugtrio|[from] ability: Water Absorb',
      '|-damage|p1b: Skarmory|70/100',
    )
    expect(at(written, 2)).toEqual(
      popup(DUGTRIO.monId, said(GEN5_EFFECT_LINES.noEffect, DUGTRIO.monId)),
    )
    expect(at(written, 3)).toEqual([
      spreadAnim(ZAPDOS.pos, 'Muddy Water'),
      subtract(SKARMORY.monId, 30),
      plural(KINDS.plain, 'Muddy Water', SKARMORY.monId),
    ])
  })
})

// Scene: Kingdra's Muddy Water meets Water Absorb and misses Articuno, so no target is left (log
// lines 145-147): the reserved animation stays empty.
describe('a spread move with no target left', () => {
  it('plays both lines and no animation', () => {
    const lines = [
      '|move|p2b: Zapdos|Muddy Water|p1a: Dugtrio|[spread] ',
      '|-immune|p1a: Dugtrio|[from] ability: Water Absorb',
      '|-miss|p2b: Zapdos|p1b: Skarmory',
    ]
    expect(writtenOf(...lines).flatMap((one) => (one.at > 0 ? one.commands : []))).toEqual([
      moveMsg(ZAPDOS.monId, 'Muddy Water'),
      ...popup(DUGTRIO.monId, said(GEN5_EFFECT_LINES.noEffect, DUGTRIO.monId)),
      said(GEN5_LINES.avoided, SKARMORY.monId),
    ])
    expect(unplayed(...lines)).toEqual([])
  })
})

// Scene: a Rock Slide hits Dugtrio and Skarmory's doll (19 of the census's 505 spread moves).
// ServerControl_DamageListCore hits the doll first through ServerControl_DamageSubstitute, a
// sequence the spread does not play yet: the action waits whole.
describe('a spread move on a doll', () => {
  const lines = [
    '|move|p1b: Skarmory|Substitute|p1b: Skarmory',
    '|-start|p1b: Skarmory|Substitute',
    '|-damage|p1b: Skarmory|75/100',
    '|move|p2a: Tyranitar|Rock Slide|p1a: Dugtrio|[spread] p1a,p1b',
    '|-activate|p1b: Skarmory|Substitute|[damage]',
    '|-damage|p1a: Dugtrio|50/100',
  ]

  it('waits whole with its cause', () => {
    expect(unplayed(...lines)).toEqual([
      'move 4 a doll among the targets',
      'effectActivate 5 a doll among the targets',
      'damage 6 a doll among the targets',
    ])
  })

  // The visitor reads the cause on each line of the action in "Not shown in the game", with the
  // move that waits (#195, plan D5).
  it('says the cause in words of its own on each line of the action', () => {
    const details = buildGen5Replay(
      doublesScriptOf('|turn|1', ...lines),
      NUMBERS,
      'gen5doublesou-1',
    ).fallbacks.flatMap((one) => (one.kind === 'unplayed' ? [one.detail] : []))
    expect(details).toEqual(Array(3).fill(unplayedDetail('doll', 'Rock Slide')))
  })
})
