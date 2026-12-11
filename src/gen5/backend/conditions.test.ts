import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { CONDITION_SEQUENCES } from './conditions.ts'
import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { cmd, constant, effectWrites, FAR, NEAR, writtenAt } from './effect-testing.ts'
import { GEN5_LINES, lineId } from './lines.ts'
import { gen5Move } from './names.ts'
import { writeScript } from './moves.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// The invented battle of REPLAY_NUMBERS: Dugtrio, mon ID 40 at position 0, against Tyranitar, mon
// ID 10 at position 1. Line 0 is the first line after `|turn|1`. The scenes take their lines from
// the Gen 2 test replays (gen2ou-2718267553, smogtours-gen2ou-993907), rewritten on this battle.
const DUGTRIO = NEAR.firstMonId
const TYRANITAR = FAR.firstMonId
const PERISH = constant('CONDITION_PERISH_SONG')
const MEAN_LOOK = constant('CONDITION_MEAN_LOOK')
const { perishSong, trapper, encore, taunt } = NUMBERS.effects.moveConditions

const line = (name: keyof typeof GEN5_EFFECT_LINES, ...args: number[]): ServerCommand => {
  const which = GEN5_EFFECT_LINES[name]
  const command = which.bank === 'set' ? 'SC_MSG_SET' : 'SC_MSG_STD'
  return { command, message: lineId(NUMBERS.text, which), args }
}
const writes = (...lines: string[]) => effectWrites(CONDITION_SEQUENCES, ...lines)

const INTRO = [
  '|gen|5',
  '|player|p1|Alice|1|',
  '|player|p2|Bob|2|',
  '|teamsize|p1|6',
  '|teamsize|p2|6',
  '|start',
  '|switch|p1a: Dugtrio|Dugtrio, M|100/100',
  '|switch|p2a: Tyranitar|Tyranitar, M|100/100',
  '|turn|1',
]

/** The commands the writer gives log line `at` after `|turn|1` in the script of `lines`. */
function written(at: number, ...lines: string[]): ServerCommand[] {
  const script = buildBattleScript(`${[...INTRO, ...lines].join('\n')}\n`)
  const { actions } = writeScript(script, NUMBERS)
  const wanted = INTRO.length + at
  return actions.flat().flatMap((event) => (event.line === wanted ? event.commands : []))
}

/** ServerControl_FaintPokemon: ServerDisplay_FaintPokemon's HP to zero and gauge, then
 * ServerControl_CheckFainted's line and SC_FAINT. */
const faintPokemon = (monId: number): ServerCommand[] => [
  cmd('SC_OP_ZERO_HP', monId),
  cmd('SC_FAINT_HP_GAUGE', monId, NUMBERS.flow.faintGaugeFlag),
  { command: 'SC_MSG_SET', message: lineId(NUMBERS.text, GEN5_LINES.fainted), args: [monId] },
  cmd('SC_FAINT', monId),
]

// Scene: Misdreavus sings Perish Song and both sides hear it (gen2ou-2718267553, lines 163 to
// 166). ServerControl_SimpleCondition adds the condition to each Pokémon with no line, as
// GetConditionAddMessage has none for it; then HandlerPerishSongStart's line at
// BTL_EVENT_MOVE_EXECUTE_EFFECTIVE.
describe('Perish Song as it is sung', () => {
  const all = writes(
    '|move|p1a: Dugtrio|Perish Song|p1a: Dugtrio',
    '|-start|p1a: Dugtrio|perish3|[silent]',
    '|-start|p2a: Tyranitar|perish3|[silent]',
    '|-fieldactivate|move: Perish Song',
  )

  it("sets each hearer's condition with the turns of the move's data and no line", () => {
    expect(writtenAt(all, 1)).toEqual([cmd('SC_OP_SET_CONDITION', DUGTRIO, PERISH, perishSong)])
    expect(writtenAt(all, 2)).toEqual([cmd('SC_OP_SET_CONDITION', TYRANITAR, PERISH, perishSong)])
  })

  it('says the song after the conditions, a line of the standard bank', () => {
    expect(writtenAt(all, 3)).toEqual([line('perishSong')])
  })

  it('has no sequence for a silent count that follows no Perish Song', () => {
    const silent = '|-start|p2a: Tyranitar|perish3|[silent]'
    const all = writes('|move|p1a: Dugtrio|Haze|p1a: Dugtrio', silent)
    expect(writtenAt(all, 1)).toBeUndefined()
    expect(writtenAt(writes(silent), 0)).toBeUndefined()
  })

  it('has no sequence for the field activation of another move', () => {
    expect(writtenAt(writes('|-fieldactivate|move: Haze'), 0)).toBeUndefined()
  })
})

// Scene: the turn ends with Skarmory's count at 3, then at 2 (gen2ou-2718267553, lines 171 and
// 185). ConditionEndTurnPerishSong puts PerishSongMessage's line with the Pokémon and the count.
describe("Perish Song's count at a turn's end", () => {
  it('says the count with the Pokémon and the number', () => {
    const all = writes('|-start|p2a: Tyranitar|perish3', '|-start|p2a: Tyranitar|perish2')
    expect(writtenAt(all, 0)).toEqual([line('perishCount', TYRANITAR, 3)])
    expect(writtenAt(all, 1)).toEqual([line('perishCount', TYRANITAR, 2)])
  })

  // Scene: Snorlax's count reaches 0, a foe's Leftovers heal it, and then the log faints Snorlax
  // (smogtours-gen2ou-993907, line 633). ConditionCuredPerishSong says the count of 0 and faints
  // the Pokémon at once through BTL_HANDLER_FAINT and ServerControl_FaintPokemon, so the log's
  // faint writes nothing.
  it('says the count of 0 and faints the Pokémon at once, before the heal between', () => {
    const lines = [
      '|-start|p2a: Tyranitar|perish0',
      '|-heal|p1a: Dugtrio|100/100|[from] item: Leftovers',
      '|faint|p2a: Tyranitar',
    ]
    expect(written(0, ...lines)).toEqual([
      line('perishCount', TYRANITAR, 0),
      ...faintPokemon(TYRANITAR),
    ])
    expect(written(2, ...lines)).toEqual([])
  })
})

// Scene: Misdreavus' Mean Look traps Skarmory (gen2ou-2718267553, lines 147 and 148).
// HandlerSpiderWeb adds the condition with the trapper's mon ID (BtlCalc_MakePokeCondition) and
// its own line, through BattleHandler_AddCondition.
describe('Mean Look', () => {
  it("sets the condition by the trapper's mon ID, then says the target can no longer escape", () => {
    const all = writes(
      '|move|p1a: Dugtrio|Mean Look|p2a: Tyranitar',
      '|-activate|p2a: Tyranitar|trapped',
    )
    const value = trapper.base + trapper.perMon * DUGTRIO
    expect(writtenAt(all, 1)).toEqual([
      cmd('SC_OP_SET_CONDITION', TYRANITAR, MEAN_LOOK, value),
      line('trapped', TYRANITAR),
    ])
  })

  it('has no sequence for a trap that follows no move of HandlerSpiderWeb', () => {
    const all = writes(
      '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar',
      '|-activate|p2a: Tyranitar|trapped',
    )
    expect(writtenAt(all, 1)).toBeUndefined()
    expect(writtenAt(writes('|-activate|p2a: Tyranitar|trapped'), 0)).toBeUndefined()
  })

  // Scene: a pin whose HandlerSpiderWeb serves Mean Look alone. The trap follows the moves the
  // generated file names, so Block's trap has no sequence and Mean Look's plays (#195).
  it('traps by the moves the numbers name for HandlerSpiderWeb', () => {
    const numbers = {
      ...NUMBERS,
      effects: { ...NUMBERS.effects, trappingMoves: ['MOVE_MEAN_LOOK'] },
    }
    const trap = (move: string) => {
      const lines = [
        `|move|p1a: Dugtrio|${move}|p2a: Tyranitar`,
        '|-activate|p2a: Tyranitar|trapped',
      ]
      const script = buildBattleScript(`${[...INTRO, ...lines].join('\n')}\n`)
      const events = writeScript(script, numbers).actions.flat()
      return events.flatMap((event) => (event.line === INTRO.length + 1 ? event.commands : []))
    }
    expect(trap('Block')).toEqual([])
    expect(trap('Mean Look')).toEqual([
      cmd('SC_OP_SET_CONDITION', TYRANITAR, MEAN_LOOK, trapper.base + trapper.perMon * DUGTRIO),
      line('trapped', TYRANITAR),
    ])
  })
})

// Scene: Gengar readies Destiny Bond (gen2ou-2718267553, lines 123 and 124), and a foe knocks it
// out (the census shape, `-activate|…|move: Destiny Bond`). HandlerDestinyBondReady puts its line;
// HandlerDestinyBondDamage faints its user through ServerControl_FaintPokemon, then says the
// attacker went down with it and faints the attacker the same way.
describe('Destiny Bond', () => {
  it('says its user tries to take its foe down', () => {
    const all = writes(
      '|move|p2a: Tyranitar|Destiny Bond|p2a: Tyranitar',
      '|-singlemove|p2a: Tyranitar|Destiny Bond',
    )
    expect(writtenAt(all, 1)).toEqual([line('destinyBond', TYRANITAR)])
  })

  it('has no sequence for another single move', () => {
    expect(writtenAt(writes('|-singlemove|p2a: Tyranitar|Grudge'), 0)).toBeUndefined()
  })

  const lines = [
    '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar',
    '|-damage|p2a: Tyranitar|0 fnt',
    '|-activate|p2a: Tyranitar|move: Destiny Bond',
    '|faint|p2a: Tyranitar',
    '|faint|p1a: Dugtrio',
  ]

  it("faints its user, then says the attacker's fall before the attacker faints", () => {
    expect(written(2, ...lines)).toEqual([
      ...faintPokemon(TYRANITAR),
      line('destinyBondTook', TYRANITAR),
    ])
    expect(written(3, ...lines)).toEqual([])
    expect(written(4, ...lines)).toEqual(faintPokemon(DUGTRIO))
  })
})

// Scene: Shuckle's Encore holds Vileplume to Sleep Powder, which it used earlier in the turn, and
// later ends (gen3randombattle-2717609379, lines 928 to 932 and 960). HandlerEncore adds the
// condition with the move it holds and a turn more for a target that used its move this turn
// (AddTurnCondition), with its own line; the condition's end says so (Condition_SetCureMessage).
describe('Encore', () => {
  const ENCORE = constant('CONDITION_ENCORE')
  const CRUNCH = gen5Move('Crunch')

  it('sets the condition by the move it holds, a turn longer for a target that acted', () => {
    const all = writes(
      '|move|p2a: Tyranitar|Crunch|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|60/100',
      '|move|p1a: Dugtrio|Encore|p2a: Tyranitar',
      '|-start|p2a: Tyranitar|Encore',
    )
    const value = encore.base + encore.acted + encore.perMove * CRUNCH
    expect(writtenAt(all, 3)).toEqual([
      cmd('SC_OP_SET_CONDITION', TYRANITAR, ENCORE, value),
      line('encored', TYRANITAR),
    ])
  })

  it("sets the handler's turns for a target that has not acted this turn", () => {
    const all = writes(
      '|move|p2a: Tyranitar|Crunch|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|60/100',
      '|',
      '|upkeep',
      '|turn|2',
      '|move|p1a: Dugtrio|Encore|p2a: Tyranitar',
      '|-start|p2a: Tyranitar|Encore',
    )
    const value = encore.base + encore.perMove * CRUNCH
    expect(writtenAt(all, 6)).toEqual([
      cmd('SC_OP_SET_CONDITION', TYRANITAR, ENCORE, value),
      line('encored', TYRANITAR),
    ])
  })

  it('has no sequence for an Encore on a Pokémon that used no move', () => {
    const all = writes('|move|p1a: Dugtrio|Encore|p2a: Tyranitar', '|-start|p2a: Tyranitar|Encore')
    expect(writtenAt(all, 1)).toBeUndefined()
  })

  it('says the Encore ended', () => {
    expect(writtenAt(writes('|-end|p2a: Tyranitar|Encore'), 0)).toEqual([
      line('encoreEnded', TYRANITAR),
    ])
  })

  it('has no sequence for a silent end', () => {
    expect(writtenAt(writes('|-end|p2a: Tyranitar|Encore|[silent]'), 0)).toBeUndefined()
  })
})

// Scene: Taunt takes hold of Malekith (smogtours-gen4ou-690421, line 29) and wears off (the census
// shape). HandlerTaunt adds the condition with its turns (BtlCalc_MakeTurnCondition) and no line
// of its own, so GetConditionAddMessage's follows; its end says so (Condition_SetCureMessage).
describe('Taunt', () => {
  it("sets the condition with the handler's turns, then says the target fell for it", () => {
    const all = writes(
      '|move|p1a: Dugtrio|Taunt|p2a: Tyranitar',
      '|-start|p2a: Tyranitar|move: Taunt',
    )
    expect(writtenAt(all, 1)).toEqual([
      cmd('SC_OP_SET_CONDITION', TYRANITAR, constant('CONDITION_TAUNT'), taunt.base),
      line('taunted', TYRANITAR),
    ])
  })

  it('has no sequence for a Taunt start that names no move', () => {
    expect(writtenAt(writes('|-start|p2a: Tyranitar|Taunt'), 0)).toBeUndefined()
  })

  it('says the Taunt wore off', () => {
    expect(writtenAt(writes('|-end|p2a: Tyranitar|move: Taunt'), 0)).toEqual([
      line('tauntWoreOff', TYRANITAR),
    ])
  })

  it('has no sequence for a silent end', () => {
    expect(writtenAt(writes('|-end|p2a: Tyranitar|move: Taunt|[silent]'), 0)).toBeUndefined()
  })
})
