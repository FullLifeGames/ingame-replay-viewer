import { describe, expect, it } from 'vitest'

import { DOUBLES_NEXT, doublesScriptOf } from '../../script/testing.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_DOUBLES_LINES as DOUBLES } from './doubles-lines.ts'
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { cmd, constant } from './effect-testing.ts'
import { gone, said, used } from './hit-item-testing.ts'
import { GEN5_LINES } from './lines.ts'
import { gen5Item, gen5Move } from './names.ts'
import { buildGen5Replay } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import { writeScript } from './moves.ts'

// A Substitute among the targets of a spread move (#225): ServerControl_DamageListCore hits the
// dolls of each group first, each through ServerControl_DamageSubstitute, then the others with one
// flash. The invented double of replay.fixtures.ts: Alice's Dugtrio, mon ID 40, stands at position
// 1 and Skarmory, 41, at position 2; Bob's Tyranitar, 10, at position 0 and Zapdos, 11, at 3.
const DUGTRIO = 40
const SKARMORY = 41
const TYRANITAR = 10
const ZAPDOS = 11
const POS: Readonly<Record<number, number>> = { 40: 1, 41: 2, 10: 0, 11: 3 }
const NAMES = { p1a: 'Dugtrio', p1b: 'Skarmory', p2a: 'Tyranitar', p2b: 'Zapdos' } as const
type Spot = keyof typeof NAMES

/** The lines that put `at` behind a doll. */
const dollOf = (at: Spot): string[] => [
  `|move|${at}: ${NAMES[at]}|Substitute|${at}: ${NAMES[at]}`,
  `|-start|${at}: ${NAMES[at]}|Substitute`,
  `|-damage|${at}: ${NAMES[at]}|75/100`,
]

/** What the writer gives each of `lines`, played with a doll before each of `dolls`: the commands
 * by the line's index, the lines that each shows, and the unplayed ones. Every line must stand in
 * a block. */
function played(dolls: readonly Spot[], ...lines: string[]) {
  const before = dolls.flatMap(dollOf)
  const script = doublesScriptOf('|turn|1', ...before, ...lines)
  const from = DOUBLES_NEXT + 1 + before.length
  const written = writeScript(script, NUMBERS).actions.flat()
  const { blocks, fallbacks } = buildGen5Replay(script, NUMBERS, 'gen5doublesou-1')
  const inBlocks = new Set(blocks.flatMap((block) => block.lines))
  return {
    at: (index: number) => written.find(({ line }) => line === from + index)?.commands,
    shows: (index: number) =>
      written.find(({ line }) => line === from + index)?.shows?.map((line) => line - from),
    unplayed: fallbacks.flatMap((one) =>
      one.kind === 'unplayed' ? [`${String(one.line - from)} ${one.cause}`] : [],
    ),
    placeless: script.events.flatMap(({ line }) =>
      line >= from && !inBlocks.has(line) ? [line - from] : [],
    ),
  }
}

const anim = (user: number, move: string): ServerCommand =>
  cmd('SC_MOVE_ANIM', POS[user] ?? Number.NaN, NUMBERS.battle.posNone, gen5Move(move), 0)
/** ServerControl_DamageSubstitute's start: the hit's effect and the doll's line. */
const struck = (monId: number, move: string, degree = 'NORMAL'): ServerCommand[] => [
  cmd('SC_DAMAGE_EFFECT', monId, constant(`TYPE_EFFECTIVENESS_${degree}`), gen5Move(move)),
  said(LINES.substituteHit, monId),
]
/** ServerControl_BreakSubstitute. */
const broken = (monId: number): ServerCommand[] => [
  said(LINES.substituteFaded, monId),
  cmd('SC_OP_DELETE_SUBSTITUTE', monId),
  cmd('SC_SUBSTITUTE_DELETE', POS[monId] ?? Number.NaN),
]
const hp = (monId: number, amount: number) => cmd('SC_OP_SUBTRACT_HP', monId, amount)
const flash = (
  kind: keyof typeof NUMBERS.flow.damageKinds,
  move: string,
  ...monIds: number[]
): ServerCommand => ({
  command: 'SC_DAMAGE_PLURAL',
  args: [monIds.length, NUMBERS.flow.damageKinds[kind], gen5Move(move)],
  bytes: monIds,
})

const SLIDE = '|move|p2a: Tyranitar|Rock Slide|p1a: Dugtrio|[spread] p1a,p1b'
const HELD = '|-activate|p1b: Skarmory|Substitute|[damage]'

// Scene: Tyranitar's Rock Slide hits Dugtrio, which resists it, and Skarmory's doll.
describe('a spread move on a doll and a Pokémon', () => {
  const RESISTED = '|-resisted|p1a: Dugtrio'
  const HIT = '|-damage|p1a: Dugtrio|60/100'
  const EXPECTED = [
    anim(TYRANITAR, 'Rock Slide'),
    ...struck(SKARMORY, 'Rock Slide'),
    hp(DUGTRIO, 40),
    flash('resisted', 'Rock Slide', DUGTRIO),
    said(DOUBLES.notVeryEffectiveOn1, DUGTRIO),
  ]

  it('hits the doll first, then the Pokémon, whose line names it', () => {
    const all = played(['p1b'], SLIDE, HELD, RESISTED, HIT)
    expect(all.at(1)).toEqual(EXPECTED)
    expect(all.at(3)).toEqual([])
    expect(all.shows(1)).toEqual([3])
    expect([all.unplayed, all.placeless]).toEqual([[], []])
  })

  it('hits the doll first where the log names it second', () => {
    const all = played(['p1b'], SLIDE, RESISTED, HIT, HELD)
    expect(all.at(2)).toEqual(EXPECTED)
    expect(all.at(3)).toEqual([])
    expect(all.shows(2)).toEqual([3])
    expect([all.unplayed, all.placeless]).toEqual([[], []])
  })

  it('takes a broken doll away before the Pokémon is hit', () => {
    const all = played(['p1b'], SLIDE, '|-end|p1b: Skarmory|Substitute', HIT)
    expect(all.at(1)).toEqual([
      anim(TYRANITAR, 'Rock Slide'),
      ...struck(SKARMORY, 'Rock Slide'),
      ...broken(SKARMORY),
      hp(DUGTRIO, 40),
      flash('plain', 'Rock Slide', DUGTRIO),
    ])
  })

  it("names no Pokémon in the doll's lines, and the other in its own", () => {
    const crits = ['|-crit|p1b: Skarmory', HELD, '|-crit|p1a: Dugtrio', HIT]
    expect(played(['p1b'], SLIDE, ...crits).at(2)).toEqual([
      anim(TYRANITAR, 'Rock Slide'),
      ...struck(SKARMORY, 'Rock Slide'),
      said(GEN5_LINES.critical),
      hp(DUGTRIO, 40),
      flash('plain', 'Rock Slide', DUGTRIO),
      said(DOUBLES.criticalOn, DUGTRIO),
    ])
  })
})

// Scene: both foes of Tyranitar's Rock Slide stand behind dolls: no HP drops and nothing flashes.
describe('a spread move on two dolls', () => {
  it('hits both, each with its lines after it', () => {
    const all = played(
      ['p1a', 'p1b'],
      SLIDE,
      '|-resisted|p1a: Dugtrio',
      '|-end|p1a: Dugtrio|Substitute',
      '|-crit|p1b: Skarmory',
      HELD,
    )
    expect(all.at(2)).toEqual([
      anim(TYRANITAR, 'Rock Slide'),
      ...struck(DUGTRIO, 'Rock Slide', 'HALF'),
      said(GEN5_LINES.notVeryEffective),
      ...broken(DUGTRIO),
      ...struck(SKARMORY, 'Rock Slide'),
      said(GEN5_LINES.critical),
    ])
    expect(all.at(4)).toEqual([])
    expect([all.unplayed, all.placeless]).toEqual([[], []])
  })
})

// Scene: Dugtrio's Discharge hits its ally Skarmory and both foes.
// ServerControl_DamageAllTargets runs the ally's group whole before the foes'.
describe('a spread move on an ally and the foes', () => {
  const DISCHARGE = '|move|p1a: Dugtrio|Discharge|p2a: Tyranitar|[spread] p1b,p2a,p2b'
  const FOES = ['|-damage|p2a: Tyranitar|70/100', '|-damage|p2b: Zapdos|80/100']

  it("hits the ally's doll, then the foes", () => {
    const ally = ['|-supereffective|p1b: Skarmory', '|-activate|p1b: Skarmory|Substitute|[damage]']
    expect(played(['p1b'], DISCHARGE, ...ally, ...FOES).at(2)).toEqual([
      anim(DUGTRIO, 'Discharge'),
      ...struck(SKARMORY, 'Discharge', 'DOUBLE'),
      said(GEN5_LINES.superEffective),
      hp(TYRANITAR, 30),
      hp(ZAPDOS, 20),
      flash('plain', 'Discharge', TYRANITAR, ZAPDOS),
    ])
  })

  it("hits the ally before a foe's doll", () => {
    const lines = [
      '|-activate|p2a: Tyranitar|Substitute|[damage]',
      '|-supereffective|p1b: Skarmory',
      '|-damage|p1b: Skarmory|50/100',
      '|-damage|p2b: Zapdos|80/100',
    ]
    expect(played(['p2a'], DISCHARGE, ...lines).at(1)).toEqual([
      anim(DUGTRIO, 'Discharge'),
      hp(SKARMORY, 50),
      flash('super', 'Discharge', SKARMORY),
      said(DOUBLES.superEffectiveOn1, SKARMORY),
      ...struck(TYRANITAR, 'Discharge'),
      hp(ZAPDOS, 20),
      flash('plain', 'Discharge', ZAPDOS),
    ])
  })
})

// Scene: Tyranitar's Earthquake meets Dugtrio's doll and Skarmory, which it does not affect.
describe('a spread move on a doll alone', () => {
  it('says who it does not affect, then hits the doll', () => {
    const quake = '|move|p2a: Tyranitar|Earthquake|p1a: Dugtrio|[spread] p1a'
    const doll = '|-activate|p1a: Dugtrio|Substitute|[damage]'
    const all = played(['p1a'], quake, '|-immune|p1b: Skarmory', doll)
    expect(all.at(1)).toEqual([said(GEN5_LINES.doesNotAffect, SKARMORY)])
    expect(all.at(2)).toEqual([anim(TYRANITAR, 'Earthquake'), ...struck(DUGTRIO, 'Earthquake')])
    expect([all.unplayed, all.placeless]).toEqual([[], []])
  })
})

// Scene: what a Pokémon beside a doll does as it is hit (hit-items.ts), and its fall.
describe('what happens to the Pokémon beside a doll', () => {
  it('hangs on by its Focus Sash after the lines', () => {
    const sash = ['|-enditem|p1a: Dugtrio|Focus Sash', '|-damage|p1a: Dugtrio|1/100']
    const all = played(['p1b'], SLIDE, HELD, ...sash)
    expect(all.at(1)).toEqual([
      anim(TYRANITAR, 'Rock Slide'),
      ...struck(SKARMORY, 'Rock Slide'),
      hp(DUGTRIO, 99),
      flash('plain', 'Rock Slide', DUGTRIO),
      used(DUGTRIO),
      said(LINES.focusSash, DUGTRIO, gen5Item('Focus Sash')),
      ...gone(DUGTRIO, 'Focus Sash'),
    ])
    expect([all.unplayed, all.placeless]).toEqual([[], []])
  })

  it('eats its berry after the doll is hit and before its HP drops', () => {
    const berry = ['|-enditem|p2b: Zapdos|Charti Berry|[eat]']
    const weakened = [...berry, '|-supereffective|p2b: Zapdos']
    const rest = ['|-enditem|p2b: Zapdos|Charti Berry|[weaken]', '|-damage|p2b: Zapdos|50/100']
    const slide = '|move|p1a: Dugtrio|Rock Slide|p2a: Tyranitar|[spread] p2a,p2b'
    const doll = '|-activate|p2a: Tyranitar|Substitute|[damage]'
    const all = played(['p2a'], slide, doll, ...weakened, ...rest)
    expect(all.at(1)).toEqual([
      anim(DUGTRIO, 'Rock Slide'),
      ...struck(TYRANITAR, 'Rock Slide'),
      used(ZAPDOS),
      said(LINES.berryWeakened, ZAPDOS, gen5Item('Charti Berry')),
      ...gone(ZAPDOS, 'Charti Berry'),
      hp(ZAPDOS, 50),
      flash('super', 'Rock Slide', ZAPDOS),
      said(DOUBLES.superEffectiveOn1, ZAPDOS),
    ])
  })

  it('falls at its own line', () => {
    const fall = ['|-damage|p1a: Dugtrio|0 fnt', '|faint|p1a: Dugtrio']
    const all = played(['p1b'], SLIDE, HELD, ...fall)
    expect(all.at(1)?.slice(-2)).toEqual([hp(DUGTRIO, 100), flash('plain', 'Rock Slide', DUGTRIO)])
    expect(all.at(3)).toContainEqual(cmd('SC_FAINT', DUGTRIO))
    expect([all.unplayed, all.placeless]).toEqual([[], []])
  })

  it("falls as Explosion's user does, after its hits", () => {
    const boom = '|move|p2b: Zapdos|Explosion|p1a: Dugtrio|[spread] p1a,p1b,p2a'
    const rest = ['|-damage|p1a: Dugtrio|40/100', '|-damage|p2a: Tyranitar|80/100']
    const lines = ['|-end|p1b: Skarmory|Substitute', ...rest, '|faint|p2b: Zapdos']
    const all = played(['p1b'], boom, ...lines)
    const names = all.at(1)?.map(({ command, args }) => `${command} ${String(args[0])}`)
    const dollAt = names?.indexOf(`SC_DAMAGE_EFFECT ${String(SKARMORY)}`)
    expect(names?.indexOf(`SC_OP_SUBTRACT_HP ${String(TYRANITAR)}`)).toBe(1)
    expect(dollAt).toBeLessThan(names?.indexOf(`SC_OP_SUBTRACT_HP ${String(DUGTRIO)}`) ?? 0)
    expect(all.at(4)).toContainEqual(cmd('SC_FAINT', ZAPDOS))
    expect([all.unplayed, all.placeless]).toEqual([[], []])
  })
})

// Scene: Copycat calls the Rock Slide, and a called move waits whole, dolls or none.
describe('a called spread move on a doll', () => {
  it('waits as a called move', () => {
    const called = `${SLIDE}|[from]move: Copycat`
    const all = played(['p1b'], called, HELD, '|-damage|p1a: Dugtrio|60/100')
    expect(all.unplayed).toEqual(['0 a called move', '1 a called move', '2 a called move'])
  })
})
