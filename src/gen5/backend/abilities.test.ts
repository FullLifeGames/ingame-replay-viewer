import { describe, expect, it } from 'vitest'

import type { ServerCommand } from '../server-cmd.ts'
import { ABILITY_SEQUENCES } from './abilities.ts'
import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { cmd, constant, effectWrites, FAR, NEAR, writtenAt } from './effect-testing.ts'
import { lineId } from './lines.ts'
import { gen5Ability } from './names.ts'
import { gen5ScriptOf, NEXT } from '../../script/testing.ts'
import { buildGen5Replay } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import { outcomesOf } from './rules.ts'

// The invented battle of REPLAY_NUMBERS: Dugtrio, mon ID 40 at position 0, against Tyranitar, mon
// ID 10 at position 1; Bob's next Pokémon takes mon ID 11. Line 0 is the first line after
// `|turn|1`. The scenes take their lines from the two Gen 5 OU test replays.
const DUGTRIO = NEAR.firstMonId
const TYRANITAR = FAR.firstMonId
const LANDORUS = FAR.firstMonId + 1

const set = (line: keyof typeof GEN5_EFFECT_LINES, ...args: number[]): ServerCommand => ({
  command: 'SC_MSG_SET',
  message: lineId(NUMBERS.text, GEN5_EFFECT_LINES[line]),
  args,
})
const writes = (...lines: string[]) => effectWrites(ABILITY_SEQUENCES, ...lines)
const popIn = (monId: number) => cmd('SC_ABILITY_POPUP_IN', monId)
const popOut = (monId: number) => cmd('SC_ABILITY_POPUP_OUT', monId)

// Scene: Landorus comes in and its Intimidate lowers Breloom's Attack (smogtours-gen5ou-862240,
// turn 5). HandlerIntimidateMemberIn runs the pop-up's start, the stat change and its end, so the
// pop-up stands from the ability's line to the drop's.
describe('Intimidate', () => {
  it('shows the pop-up at the ability and closes it after the drop of its run', () => {
    const all = writes(
      '|switch|p2a: Landorus|Landorus-Therian, M|100/100',
      '|-ability|p2a: Landorus|Intimidate|boost',
      '|-unboost|p1a: Dugtrio|atk|1',
    )
    const args = [DUGTRIO, constant('BATTLEMON_ATTACK_STAGE'), 1]
    expect(writtenAt(all, 1)).toEqual([popIn(LANDORUS)])
    expect(writtenAt(all, 2)).toEqual([
      cmd('SC_OP_LOWER_STAT_STAGE', ...args),
      cmd('SC_STAT_DOWN_EFFECT', ...args),
      set('statFell', ...args),
      popOut(LANDORUS),
    ])
  })

  it('closes the pop-up at once when no drop follows', () => {
    const all = writes(
      '|-ability|p2a: Tyranitar|Intimidate|boost',
      '|-fail|p1a: Dugtrio|unboost|Attack|[from] ability: Hyper Cutter|[of] p1a: Dugtrio',
    )
    expect(writtenAt(all, 0)).toEqual([popIn(TYRANITAR), popOut(TYRANITAR)])
  })

  it('leaves a drop outside its run and every other ability', () => {
    const all = writes(
      '|move|p1a: Dugtrio|Close Combat|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|20/100',
      '|-unboost|p1a: Dugtrio|def|1',
      '|-ability|p2a: Tyranitar|Unnerve',
      '|-ability|p1a: Dugtrio|Intimidate|boost',
      '|-unboost|p1a: Dugtrio|atk|1',
    )
    expect([2, 3, 5].map((at) => writtenAt(all, at))).toEqual([undefined, undefined, undefined])
    expect(writtenAt(all, 4)).toEqual([popIn(DUGTRIO), popOut(DUGTRIO)])
  })
})

// Scene: Scizor's Quick Attack hits Ferrothorn, whose Iron Barbs hurt Scizor
// (gen5ou-2718717830, turn 19). HandlerRoughSkin's damage goes through BattleHandler_Damage with
// its holder's pop-up around it.
describe('Iron Barbs', () => {
  it("wraps the attacker's HP, gauge and line in the holder's pop-up", () => {
    const all = writes(
      '|move|p1a: Dugtrio|Quick Attack|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|83/100',
      '|-damage|p1a: Dugtrio|88/100|[from] ability: Iron Barbs|[of] p2a: Tyranitar',
    )
    expect(writtenAt(all, 2)).toEqual([
      popIn(TYRANITAR),
      cmd('SC_OP_SUBTRACT_HP', DUGTRIO, 12),
      cmd('SC_UPDATE_HP_GAUGE', DUGTRIO),
      set('ironBarbs', DUGTRIO),
      popOut(TYRANITAR),
    ])
  })
})

// Scene: Absol's Sucker Punch hits Garchomp, whose Rough Skin hurts Absol (census replay
// gen5ou-2720870256, turn 16). Rough Skin and Iron Barbs share HandlerRoughSkin, so the commands
// are Iron Barbs' with Rough Skin's holder.
describe('Rough Skin', () => {
  it("wraps the attacker's HP, gauge and line in the holder's pop-up, as Iron Barbs", () => {
    const all = writes(
      '|move|p1a: Dugtrio|Sucker Punch|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|6/100',
      '|-damage|p1a: Dugtrio|88/100|[from] ability: Rough Skin|[of] p2a: Tyranitar',
    )
    expect(writtenAt(all, 2)).toEqual([
      popIn(TYRANITAR),
      cmd('SC_OP_SUBTRACT_HP', DUGTRIO, 12),
      cmd('SC_UPDATE_HP_GAUGE', DUGTRIO),
      set('ironBarbs', DUGTRIO),
      popOut(TYRANITAR),
    ])
  })
})

// Scene: Breloom's Poison Heal restores HP at the turn's end (smogtours-gen5ou-862240, turn 2).
// HandlerPoisonHeal's heal goes through BattleHandler_RecoverHP with the pop-up and no line.
describe('Poison Heal', () => {
  it('wraps the heal effect, the HP and the gauge in the pop-up, with no line', () => {
    const all = writes(
      '|move|p2a: Tyranitar|Rock Slide|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|25/100',
      '|-heal|p1a: Dugtrio|38/100 tox|[from] ability: Poison Heal',
    )
    expect(writtenAt(all, 2)).toEqual([
      popIn(DUGTRIO),
      cmd('SC_EFFECT_BY_POS', NEAR.pos, NUMBERS.flow.recoverEffect),
      cmd('SC_OP_ADD_HP', DUGTRIO, 13),
      cmd('SC_UPDATE_HP_GAUGE', DUGTRIO),
      popOut(DUGTRIO),
    ])
  })

  it('leaves the heals and damage of other causes', () => {
    const all = writes(
      '|-damage|p1a: Dugtrio|80/100|[from] item: Life Orb',
      '|-heal|p1a: Dugtrio|90/100|[from] item: Leftovers',
      '|-heal|p2a: Tyranitar|100/100|[from] ability: Volt Absorb|[of] p1a: Dugtrio',
    )
    expect([0, 1, 2].map((at) => writtenAt(all, at))).toEqual([undefined, undefined, undefined])
  })
})

// Scene: Tentacruel's Rain Dish restores HP at the turn's end in rain (census replay
// gen5ou-2721015089, turn 8). HandlerRainDish and HandlerIceBody heal through
// CommonWeatherRecoveryAbility, which asks BattleHandler_RecoverHP with the pop-up and no line.
describe('Rain Dish and Ice Body', () => {
  it("wraps Rain Dish's and Ice Body's heal in the pop-up, as Poison Heal's", () => {
    const all = writes(
      '|move|p2a: Tyranitar|Rock Slide|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|80/100',
      '|-heal|p1a: Dugtrio|86/100|[from] ability: Rain Dish',
      '|-heal|p1a: Dugtrio|92/100|[from] ability: Ice Body',
    )
    const heal = (hp: number) => [
      popIn(DUGTRIO),
      cmd('SC_EFFECT_BY_POS', NEAR.pos, NUMBERS.flow.recoverEffect),
      cmd('SC_OP_ADD_HP', DUGTRIO, hp),
      cmd('SC_UPDATE_HP_GAUGE', DUGTRIO),
      popOut(DUGTRIO),
    ]
    expect([2, 3].map((at) => writtenAt(all, at))).toEqual([heal(6), heal(6)])
  })
})

// Scene: Toxicroak's Dry Skin restores HP at the turn's end in rain (smogtours-gen5ou-996395,
// turn 24), and takes some in sun, where the log names the holder as the source. In rain
// HandlerDrySkinWeather heals as Rain Dish does. In sun it runs the pop-up's start, a
// BTL_HANDLER_DAMAGE with no line, and the pop-up's end.
describe('Dry Skin', () => {
  it("wraps the rain's heal in the pop-up, as Rain Dish's", () => {
    const all = writes(
      '|-damage|p1a: Dugtrio|69/100',
      '|-heal|p1a: Dugtrio|82/100|[from] ability: Dry Skin',
    )
    expect(writtenAt(all, 1)).toEqual([
      popIn(DUGTRIO),
      cmd('SC_EFFECT_BY_POS', NEAR.pos, NUMBERS.flow.recoverEffect),
      cmd('SC_OP_ADD_HP', DUGTRIO, 13),
      cmd('SC_UPDATE_HP_GAUGE', DUGTRIO),
      popOut(DUGTRIO),
    ])
  })

  it.each(['', '|[of] p1a: Dugtrio'])("wraps the sun's damage in the pop-up, no line%s", (of) => {
    const all = writes(`|-damage|p1a: Dugtrio|88/100|[from] ability: Dry Skin${of}`)
    expect(writtenAt(all, 0)).toEqual([
      popIn(DUGTRIO),
      cmd('SC_OP_SUBTRACT_HP', DUGTRIO, 12),
      cmd('SC_UPDATE_HP_GAUGE', DUGTRIO),
      popOut(DUGTRIO),
    ])
  })
})

// Scene: Charizard's Solar Power hurts it at the turn's end in sun (#195, R25). HandlerSolarPowerWeather
// runs what HandlerDrySkinWeather does in sun: the pop-up's start, a BTL_HANDLER_DAMAGE with no line,
// and the pop-up's end.
describe('Solar Power', () => {
  it.each(['', '|[of] p1a: Dugtrio'])("wraps the sun's damage in the pop-up, no line%s", (of) => {
    const all = writes(`|-damage|p1a: Dugtrio|88/100|[from] ability: Solar Power${of}`)
    expect(writtenAt(all, 0)).toEqual([
      popIn(DUGTRIO),
      cmd('SC_OP_SUBTRACT_HP', DUGTRIO, 12),
      cmd('SC_UPDATE_HP_GAUGE', DUGTRIO),
      popOut(DUGTRIO),
    ])
  })
})

// Scene: Excadrill comes in after the leads and its Mold Breaker shows (census replay
// gen5ou-2720572915), as do Kyurem-Black's Teravolt (smogtours-gen5ou-996448), Reshiram's
// Turboblaze and Raikou's Pressure (gen5ou-2720893786), each played by Bob's next Pokémon.
// HandlerMoldBreakerMemberIn picks the line by the ability, and HandlerPressureMemberIn sets up its
// own; each runs the pop-up's start, a BTL_HANDLER_MESSAGE with the line and the holder, and the
// pop-up's end.
describe('an ability that shows as its Pokémon comes in', () => {
  const NEXT_FAR = FAR.firstMonId + 1

  it.each([
    ['Excadrill', 'Mold Breaker', 'moldBreaker'],
    ['Zekrom', 'Teravolt', 'teravolt'],
    ['Reshiram', 'Turboblaze', 'turboblaze'],
    ['Aerodactyl', 'Pressure', 'pressure'],
  ] as const)("shows %s's %s with its own line in the pop-up", (species, name, line) => {
    const all = writes(
      `|switch|p2a: ${species}|${species}|100/100`,
      `|-ability|p2a: ${species}|${name}`,
    )
    expect(writtenAt(all, 1)).toEqual([popIn(NEXT_FAR), set(line, NEXT_FAR), popOut(NEXT_FAR)])
  })

  it('leaves the line of an ability that a move copies', () => {
    const all = writes('|-ability|p2a: Tyranitar|Pressure|[from] move: Role Play|[of] p1a: Dugtrio')
    expect(writtenAt(all, 0)).toBeUndefined()
  })

  // Scene: Tyranitar leads and shows Pressure before the first turn, where the game plays its own
  // switch-in effects.
  it("leaves a lead's line before the first turn to the game", () => {
    const script = gen5ScriptOf('|-ability|p2a: Tyranitar|Pressure')
    const replay = buildGen5Replay(script, NUMBERS, 'gen5ou-1')
    expect(outcomesOf(script.events).at(-1)).toEqual({ as: 'game' })
    expect(replay.blocks.filter((block) => block.lines.includes(NEXT))).toEqual([])
    expect(replay.fallbacks.filter((one) => 'line' in one && one.line === NEXT)).toEqual([])
  })
})

// Scene: Porygon2 comes in and traces Torrent (gen3ou-2717564545). HandlerTrace asks for the ability's
// change with the pop-up, and BattleHandler_AbilityChange closes the pop-up twice.
describe('Trace', () => {
  const traced = (ability: string, id: number) => {
    const all = writes(
      '|switch|p2a: Porygon2|Porygon2|100/100',
      `|-ability|p2a: Porygon2|${ability}|Trace|[from] ability: Trace|[of] p1a: Dugtrio`,
    )
    expect(writtenAt(all, 1)).toEqual([
      popIn(LANDORUS),
      cmd('SC_CHANGE_ABILITY', LANDORUS, id),
      set('traced', DUGTRIO, id),
      cmd('SC_OP_CHANGE_ABILITY', LANDORUS, id),
      popOut(LANDORUS),
      popOut(LANDORUS),
    ])
  }

  it.each(['Torrent', 'Intimidate'])('changes the ability to %s inside the pop-up', (ability) => {
    traced(ability, gen5Ability(ability))
  })

  it('has no sequence with no Pokémon it traced', () => {
    const all = writes('|-ability|p2a: Tyranitar|Torrent|[from] ability: Trace')
    expect(writtenAt(all, 0)).toBeUndefined()
  })
})

// Scene: Gyarados' Intimidate meets Metagross' Clear Body (smogtours-gen3ou-994128).
// HandlerClearBodyGuard shows its line in a pop-up of its own inside Intimidate's.
describe('Clear Body', () => {
  const kept = (ability: string) =>
    `|-fail|p1a: Dugtrio|unboost|[from] ability: ${ability}|[of] p1a: Dugtrio`
  const pop = [popIn(DUGTRIO), set('statsKept', DUGTRIO), popOut(DUGTRIO)]

  it.each(['Clear Body', 'White Smoke'])(
    "keeps the stats by %s inside Intimidate's run",
    (name) => {
      const all = writes('|-ability|p2a: Tyranitar|Intimidate|boost', kept(name))
      expect(writtenAt(all, 0)).toEqual([popIn(TYRANITAR)])
      expect(writtenAt(all, 1)).toEqual([...pop, popOut(TYRANITAR)])
    },
  )

  it('keeps them alone after a move', () => {
    const all = writes('|move|p2a: Tyranitar|Growl|p1a: Dugtrio', kept('Clear Body'))
    expect(writtenAt(all, 1)).toEqual(pop)
  })
})
