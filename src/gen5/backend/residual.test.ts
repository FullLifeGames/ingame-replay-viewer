import { describe, expect, it } from 'vitest'

import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { sequenceCommands } from './effect-scene.ts'
import {
  cmd,
  constant,
  effectWrites,
  effectWritesBy,
  FAR,
  NEAR,
  numberOf,
  writtenAt,
} from './effect-testing.ts'
import { lineId } from './lines.ts'
import { gen5Move } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import { RESIDUAL_SEQUENCES } from './residual.ts'

// The invented battle of REPLAY_NUMBERS: Dugtrio, mon ID 40 at position 0, against Tyranitar, mon
// ID 10 at position 1; Bob's next Pokémon takes mon ID 11. The scenes take their lines from the
// Gen 3 test replays (smogtours-gen3ou-994176, smogtours-gen3ou-994141,
// gen3randombattle-2717609379), rewritten on this battle.
const DUGTRIO = { monId: NEAR.firstMonId, pos: NEAR.pos }
const TYRANITAR = { monId: FAR.firstMonId, pos: FAR.pos }
const SKARMORY = FAR.firstMonId + 1
const { seeder, binder, leechSeedEffect, bindEffects } = NUMBERS.effects.moveConditions
const WRAP = gen5Move('Wrap')

const line = (name: keyof typeof GEN5_EFFECT_LINES, ...args: number[]): ServerCommand => {
  const which = GEN5_EFFECT_LINES[name]
  const command = which.bank === 'set' ? 'SC_MSG_SET' : 'SC_MSG_STD'
  return { command, message: lineId(NUMBERS.text, which), args }
}
const writes = (...lines: string[]) => effectWrites(RESIDUAL_SEQUENCES, ...lines)

// Scene: Celebi seeds Suicune, and at the turn's end the seed saps Suicune and heals Celebi
// (smogtours-gen3ou-994176, lines 543 to 551). ServerControl_MoveConditionCore adds the condition
// with the seeder's position (HandlerLeechSeed) and GetConditionAddMessage's line;
// ConditionEndTurnLeechSeed's damage plays its effect between the two positions, moves the bar and
// says the sapping, and its drain heals the seeder through ServerControl_DrainCore with no line.
describe('Leech Seed', () => {
  const all = writes(
    '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar',
    '|-damage|p2a: Tyranitar|40/100',
    '|move|p2a: Tyranitar|Leech Seed|p1a: Dugtrio',
    '|-start|p1a: Dugtrio|move: Leech Seed',
    '|',
    '|-damage|p1a: Dugtrio|88/100|[from] Leech Seed|[of] p2a: Tyranitar',
    '|-heal|p2a: Tyranitar|52/100|[silent]',
    '|upkeep',
  )

  it("sets the condition by the seeder's position, then says the seeding", () => {
    const value = seeder.base + seeder.perPos * TYRANITAR.pos
    expect(writtenAt(all, 3)).toEqual([
      cmd('SC_OP_SET_CONDITION', DUGTRIO.monId, constant('CONDITION_LEECH_SEED'), value),
      line('seeded', DUGTRIO.monId),
    ])
  })

  it('plays the effect between the positions, takes the HP and says the sapping', () => {
    expect(writtenAt(all, 5)).toEqual([
      cmd('SC_EFFECT_BETWEEN_POS', TYRANITAR.pos, DUGTRIO.pos, leechSeedEffect),
      cmd('SC_OP_SUBTRACT_HP', DUGTRIO.monId, 12),
      cmd('SC_UPDATE_HP_GAUGE', DUGTRIO.monId),
      line('sapped', DUGTRIO.monId),
    ])
  })

  it('heals the seeder with the heal effect and no line', () => {
    expect(writtenAt(all, 6)).toEqual([
      cmd('SC_EFFECT_BY_POS', TYRANITAR.pos, NUMBERS.flow.recoverEffect),
      cmd('SC_OP_ADD_HP', TYRANITAR.monId, 12),
      cmd('SC_UPDATE_HP_GAUGE', TYRANITAR.monId),
    ])
  })

  it('has no sequence for a silent heal after no sapping', () => {
    const lines = ['|-damage|p2a: Tyranitar|40/100', '|-heal|p2a: Tyranitar|52/100|[silent]']
    expect(writtenAt(writes(...lines), 1)).toBeUndefined()
  })
})

// Scene: Blissey's Wish comes true for Skarmory, who came in after it (smogtours-gen3ou-994141,
// line 559). HandlerPosWish heals the Pokémon at the position through BattleHandler_RecoverHP:
// ServerControl_RecoverHPCore's effect, HP and gauge, then its line with the wisher.
describe('Wish', () => {
  it('heals the Pokémon in place and names the wisher', () => {
    const all = writes(
      '|move|p2a: Tyranitar|Wish|p2a: Tyranitar',
      '|',
      '|upkeep',
      '|turn|2',
      '|switch|p2a: Skarmory|Skarmory, M|100/100',
      '|move|p1a: Dugtrio|Rock Slide|p2a: Skarmory',
      '|-damage|p2a: Skarmory|50/100',
      '|',
      '|-heal|p2a: Skarmory|100/100|[from] move: Wish|[wisher] Tyranitar',
      '|upkeep',
    )
    expect(writtenAt(all, 8)).toEqual([
      cmd('SC_EFFECT_BY_POS', TYRANITAR.pos, NUMBERS.flow.recoverEffect),
      cmd('SC_OP_ADD_HP', SKARMORY, 50),
      cmd('SC_UPDATE_HP_GAUGE', SKARMORY),
      line('wishCameTrue', TYRANITAR.monId),
    ])
  })
})

// Scene: Shuckle's Wrap holds Murkrow, hurts it at the turn's end and lets go
// (gen3randombattle-2717609379, lines 115 to 120 and 681). ServerControl_DamageAddCondition adds
// the condition with the binder's mon ID and the move (HandlerBind) and HandlerBindTextSet's line;
// ConditionEndTurnBind's damage plays the move's effect at the held Pokémon, moves the bar and says
// the move; the condition's end says the move it frees from (Condition_SetCureMessage).
describe('Wrap', () => {
  const all = writes(
    '|move|p1a: Dugtrio|Wrap|p2a: Tyranitar',
    '|-damage|p2a: Tyranitar|90/100',
    '|-activate|p2a: Tyranitar|move: Wrap|[of] p1a: Dugtrio',
    '|',
    '|-damage|p2a: Tyranitar|84/100|[from] move: Wrap|[partiallytrapped]',
    '|upkeep',
    '|turn|2',
    '|',
    '|-end|p2a: Tyranitar|Wrap|[partiallytrapped]',
    '|upkeep',
  )

  it('sets the condition by the binder and the move, then says the wrap with both', () => {
    const value = binder.base + binder.perMon * DUGTRIO.monId + binder.perMove * WRAP
    expect(writtenAt(all, 2)).toEqual([
      cmd('SC_OP_SET_CONDITION', TYRANITAR.monId, constant('CONDITION_BIND'), value),
      line('wrapped', TYRANITAR.monId, DUGTRIO.monId),
    ])
  })

  it("plays the move's effect at the held Pokémon, takes the HP and says the move", () => {
    expect(writtenAt(all, 4)).toEqual([
      cmd('SC_EFFECT_BY_POS', TYRANITAR.pos, numberOf(bindEffects, 'MOVE_WRAP')),
      cmd('SC_OP_SUBTRACT_HP', TYRANITAR.monId, 6),
      cmd('SC_UPDATE_HP_GAUGE', TYRANITAR.monId),
      line('hurtByBind', TYRANITAR.monId, WRAP),
    ])
  })

  it('says the Pokémon is free of the move', () => {
    expect(writtenAt(all, 8)).toEqual([line('freedFromBind', TYRANITAR.monId, WRAP)])
  })

  // Scene: the binder left or fainted, and its own event let the hold go (trap-clear.test.ts).
  it('writes nothing for a silent end of a hold that its binder let go', () => {
    const silent = writes('|-end|p2a: Tyranitar|Wrap|[partiallytrapped]|[silent]')
    expect(writtenAt(silent, 0)).toEqual([])
  })

  it("throws by name where bw2.json has no effect of the move's damage", () => {
    const moveConditions = { ...NUMBERS.effects.moveConditions, bindEffects: {} }
    const numbers = { ...NUMBERS, effects: { ...NUMBERS.effects, moveConditions } }
    const squeeze = () =>
      effectWritesBy(
        (scene, event) => sequenceCommands(RESIDUAL_SEQUENCES, { ...scene, numbers }, event),
        '|-damage|p2a: Tyranitar|84/100|[from] move: Wrap|[partiallytrapped]',
      )
    expect(squeeze).toThrow("bw2.json has no effect of Wrap's damage")
  })

  it('has no sequence for a binding move whose start has no line of ours', () => {
    const lines = [
      '|move|p1a: Dugtrio|Fire Spin|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|90/100',
      '|-activate|p2a: Tyranitar|move: Fire Spin|[of] p1a: Dugtrio',
      '|-damage|p2a: Tyranitar|84/100|[from] move: Fire Spin|[partiallytrapped]',
      '|-end|p2a: Tyranitar|Fire Spin|[partiallytrapped]',
    ]
    const fireSpin = writes(...lines)
    expect([2, 3, 4].map((at) => writtenAt(fireSpin, at))).toEqual([
      undefined,
      undefined,
      undefined,
    ])
  })
})
