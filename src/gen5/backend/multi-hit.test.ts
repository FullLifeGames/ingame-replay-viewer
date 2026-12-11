import { describe, expect, it } from 'vitest'

import { gen5ScriptOf, NEXT } from '../../script/testing.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { causeOf } from './fallbacks.ts'
import { GEN5_LINES, lineId } from './lines.ts'
import { writeScript } from './moves.ts'
import { gen5Move } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// The invented battle of REPLAY_NUMBERS: Alice's Dugtrio, mon ID 40, stands at position 0, and
// Bob's Tyranitar, mon ID 10, at position 1. Line NEXT is `|turn|1`. The scenes take their lines
// from gen3ou-2717564545 and the shapes of the census's multi-hits, rewritten on this battle.
const DUGTRIO = { monId: 40, pos: 0 }
const TYRANITAR = { monId: 10, pos: 1 }
const KINDS = NUMBERS.flow.damageKinds
const ROCK_BLAST = gen5Move('Rock Blast')

const std = (line: Parameters<typeof lineId>[1]): ServerCommand => ({
  command: 'SC_MSG_STD',
  message: lineId(NUMBERS.text, line),
  args: [],
})

/** One hit of Tyranitar's Rock Blast on Dugtrio: its own animation with the plain look, the HP
 * drop, and the flash with the hit's sound. */
const hitOn = (amount: number, kind: number): ServerCommand[] => [
  { command: 'SC_MOVE_ANIM', args: [TYRANITAR.pos, DUGTRIO.pos, ROCK_BLAST, 0] },
  { command: 'SC_OP_SUBTRACT_HP', args: [DUGTRIO.monId, amount] },
  { command: 'SC_DAMAGE_PLURAL', args: [1, kind, ROCK_BLAST], bytes: [DUGTRIO.monId] },
]

/** The hit count's line with the count. */
const counted = (hits: number): ServerCommand => ({
  command: 'SC_MSG_STD',
  message: lineId(NUMBERS.text, GEN5_EFFECT_LINES.hitCount),
  args: [hits],
})

/** What the writer gives each line after `|turn|1` of the short log `lines`, by its offset, and
 * its unplayed fallbacks by event, offset and cause. */
function written(...lines: string[]) {
  const { actions, fallbacks } = writeScript(gen5ScriptOf('|turn|1', ...lines), NUMBERS)
  const at = (offset: number) =>
    actions.flat().flatMap((event) => (event.line === NEXT + offset ? event.commands : []))
  const listed = fallbacks.flatMap((one) =>
    one.kind === 'unplayed'
      ? [`${one.event} ${String(one.line - NEXT)}: ${String(causeOf(one))}`]
      : [],
  )
  return { at, listed }
}

const ROCK_BLAST_LINE = '|move|p2a: Tyranitar|Rock Blast|p1a: Dugtrio'

// Scene: Armaldo's Rock Blast hits Ninetales twice, super effectively (gen3ou-2717564545, lines 35
// to 40). ServerControl_DamageMultiHit leaves the move's reserved animation empty; each hit puts
// its own SC_MOVE_ANIM, then the damage list; after the loop the effectiveness line once, then the
// hit count's standard line with the count.
describe('a multi-hit move that hits twice', () => {
  const { at, listed } = written(
    ROCK_BLAST_LINE,
    '|-supereffective|p1a: Dugtrio',
    '|-damage|p1a: Dugtrio|76/100',
    '|-supereffective|p1a: Dugtrio',
    '|-damage|p1a: Dugtrio|48/100',
    '|-hitcount|p1a: Dugtrio|2',
  )

  it('sends the move line with no animation', () => {
    expect(at(1)).toEqual([{ command: 'SC_MOVE_MSG', args: [TYRANITAR.monId, ROCK_BLAST] }])
  })

  it('sends each hit with its animation, its HP drop and its sound, and no line', () => {
    expect(at(3)).toEqual(hitOn(24, KINDS.super))
    expect(at(5)).toEqual(hitOn(28, KINDS.super))
  })

  it('says the effectiveness once, then the count', () => {
    expect(at(6)).toEqual([std(GEN5_LINES.superEffective), counted(2)])
  })

  it('lists nothing', () => {
    expect(listed).toEqual([])
  })
})

// Scene: a critical hit on the second of three hits (the census's `-crit` amid the hits).
// ServerControl_DamageListCore puts the critical hit's line after that hit's damage alone.
describe('a critical hit amid the hits', () => {
  const { at, listed } = written(
    ROCK_BLAST_LINE,
    '|-damage|p1a: Dugtrio|90/100',
    '|-crit|p1a: Dugtrio',
    '|-damage|p1a: Dugtrio|70/100',
    '|-damage|p1a: Dugtrio|60/100',
    '|-hitcount|p1a: Dugtrio|3',
  )

  it('says the critical hit after its own hit', () => {
    expect(at(2)).toEqual(hitOn(10, KINDS.plain))
    expect(at(4)).toEqual([...hitOn(20, KINDS.plain), std(GEN5_LINES.critical)])
    expect(at(5)).toEqual(hitOn(10, KINDS.plain))
  })

  it('says no effectiveness for plain hits, only the count', () => {
    expect(at(6)).toEqual([counted(3)])
    expect(listed).toEqual([])
  })
})

// Scene: Bullet Seed's hits are resisted. BtlFlowHitWork_SetEffectiveness
// keeps the first hit's effectiveness that is not plain, and the line follows the loop once.
describe('a multi-hit that is resisted', () => {
  const { at, listed } = written(
    '|move|p2a: Tyranitar|Bullet Seed|p1a: Dugtrio',
    '|-resisted|p1a: Dugtrio',
    '|-damage|p1a: Dugtrio|95/100',
    '|-resisted|p1a: Dugtrio',
    '|-damage|p1a: Dugtrio|90/100',
    '|-hitcount|p1a: Dugtrio|2',
  )

  it('says that it is not very effective once, then the count', () => {
    expect(at(6)).toEqual([std(GEN5_LINES.notVeryEffective), counted(2)])
    expect(listed).toEqual([])
  })
})

// Scene: the last hit knocks the target out (the census's `-damage … 0 fnt`, `-hitcount`, `faint`).
// ServerControl_CheckFainted puts SC_FAINT after that hit with no line, as the multi-hit's target's
// line waits; after the loop come the effectiveness, the count, then the fainted line.
describe('a multi-hit that knocks its target out', () => {
  const { at, listed } = written(
    ROCK_BLAST_LINE,
    '|-damage|p1a: Dugtrio|30/100',
    '|-damage|p1a: Dugtrio|0 fnt',
    '|-hitcount|p1a: Dugtrio|2',
    '|faint|p1a: Dugtrio',
  )

  it('faints the target right after the hit that took its HP', () => {
    expect(at(3)).toEqual([
      ...hitOn(30, KINDS.plain),
      { command: 'SC_FAINT', args: [DUGTRIO.monId] },
    ])
  })

  it('says the count, then the fainted line once', () => {
    expect(at(4)).toEqual([counted(2)])
    expect(at(5)).toEqual([
      {
        command: 'SC_MSG_SET',
        message: lineId(NUMBERS.text, GEN5_LINES.fainted),
        args: [DUGTRIO.monId],
      },
    ])
    expect(listed).toEqual([])
  })
})

// Scene: the last hit knocks the target out and the log puts the faint before the count (the
// census's common order, `-damage … 0 fnt`, `faint`, `-hitcount`). The writer plays the count
// before the faint alone, so the whole move waits as several hits, listed and none dropped.
describe('a multi-hit whose faint comes before its count', () => {
  it('waits whole, each of its events listed as several hits', () => {
    const { listed } = written(
      ROCK_BLAST_LINE,
      '|-damage|p1a: Dugtrio|30/100',
      '|-damage|p1a: Dugtrio|0 fnt',
      '|faint|p1a: Dugtrio',
      '|-hitcount|p1a: Dugtrio|2',
    )
    expect(listed).toEqual(
      ['move 1', 'damage 2', 'damage 3', 'hitCount 5'].map((at) => `${at}: several hits`),
    )
  })
})

// Scene: the census's multi-hit whose faint comes before its count, with an effectiveness line
// before each hit and a critical hit on the last (#195, R34). The script folds those lines into
// the hits, so each folded line gets a row of its own beside its hit's, and every row names the
// move that waits whole (plan D5, D9).
describe('a multi-hit that waits whole with lines folded into its hits', () => {
  const { fallbacks } = writeScript(
    gen5ScriptOf(
      '|turn|1',
      ROCK_BLAST_LINE,
      '|-supereffective|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|50/100',
      '|-supereffective|p1a: Dugtrio',
      '|-crit|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|0 fnt',
      '|faint|p1a: Dugtrio',
      '|-hitcount|p1a: Dugtrio|2',
    ),
    NUMBERS,
  )
  const rows = fallbacks.flatMap((one) => (one.kind === 'unplayed' ? [one] : []))

  it('lists each folded line beside the move, the hits and the count', () => {
    expect(rows.map((one) => `${one.event} ${String(one.line - NEXT)}`)).toEqual([
      'move 1',
      'damage 2',
      'damage 3',
      'damage 4',
      'damage 5',
      'damage 6',
      'hitCount 8',
    ])
    expect(new Set(rows.map(causeOf))).toEqual(new Set(['several hits']))
  })

  it('names Rock Blast on every row', () => {
    expect(new Set(rows.map((one) => one.detail))).toEqual(
      new Set(['Rock Blast: part of a move that hits more than once']),
    )
  })
})

// Scene: an item reacts between the hits (the census's `-enditem` amid the hits, 1 of 32), or a hit
// lands on a doll. The writer copies no such loop yet, so the whole action still waits; the item's
// own event plays by its module, as before.
describe('a multi-hit with another event between its hits', () => {
  it('waits whole when an item reacts between the hits', () => {
    const { listed } = written(
      ROCK_BLAST_LINE,
      '|-damage|p1a: Dugtrio|80/100',
      '|-enditem|p1a: Dugtrio|Air Balloon',
      '|-damage|p1a: Dugtrio|60/100',
      '|-hitcount|p1a: Dugtrio|2',
    )
    expect(listed).toEqual(
      ['move 1', 'damage 2', 'damage 4', 'hitCount 5'].map((at) => `${at}: several hits`),
    )
  })

  it('waits whole when a hit lands on a doll', () => {
    const { at, listed } = written(
      '|-start|p1a: Dugtrio|Substitute',
      '|-damage|p1a: Dugtrio|75/100',
      ROCK_BLAST_LINE,
      '|-activate|p1a: Dugtrio|move: Substitute|[damage]',
      '|-damage|p1a: Dugtrio|60/100',
      '|-hitcount|p1a: Dugtrio|2',
    )
    expect(at(3)).toEqual([])
    expect(listed.filter((one) => one.startsWith('move'))).toEqual(['move 3: several hits'])
  })

  it('lists a hit count with no multi-hit before it', () => {
    expect(written('|-hitcount|p1a: Dugtrio|2').listed).toEqual(['hitCount 1: several hits'])
  })
})
