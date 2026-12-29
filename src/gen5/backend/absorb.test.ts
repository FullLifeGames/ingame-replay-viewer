import { describe, expect, it } from 'vitest'

import { scriptOf } from '../../script/testing.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { gen5Ability } from './names.ts'
import { ABSORB_SEQUENCES } from './absorb.ts'
import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { cmd, constant, effectWrites, NEAR, writtenAt } from './effect-testing.ts'
import { lineId } from './lines.ts'
import { writeScript } from './moves.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// The invented battle of REPLAY_NUMBERS: Dugtrio, mon ID 40 at position 0, against Tyranitar.
// Line 0 is the first line after `|turn|1`. Dugtrio stands in for each holder: the log names the
// ability, and the absorbing sequences take it from there. Sticky Hold against Trick asks for a
// species that can hold it, so Gastrodon comes in as mon ID 41.
const DUGTRIO = NEAR.firstMonId
const GASTRODON = NEAR.firstMonId + 1

const set = (line: keyof typeof GEN5_EFFECT_LINES, ...args: number[]): ServerCommand => ({
  command: 'SC_MSG_SET',
  message: lineId(NUMBERS.text, GEN5_EFFECT_LINES[line]),
  args,
})
const popup = (monId: number, ...commands: ServerCommand[]) => [
  cmd('SC_ABILITY_POPUP_IN', monId),
  ...commands,
  cmd('SC_ABILITY_POPUP_OUT', monId),
]
const writes = (...lines: string[]) => effectWrites(ABSORB_SEQUENCES, ...lines)
const HURT = '|-damage|p1a: Dugtrio|60/100|[from] Stealth Rock'

// Scene: Surf into Water Absorb, Thunderbolt into Volt Absorb: CommonTypeRecoverHP pushes
// BTL_HANDLER_RECOVER_HP with the pop-up, so BattleHandler_RecoverHP opens it, heals through
// ServerControl_RecoverHPCore, sets the handler's line and closes it; at full HP it pushes a
// BTL_HANDLER_MESSAGE with the pop-up and the doesn't-affect line.
describe('an absorbing heal', () => {
  it.each([
    ['Water Absorb', 'Surf'],
    ['Dry Skin', 'Surf'],
    ['Volt Absorb', 'Thunderbolt'],
  ])("%s's heal plays the pop-up, the heal and its line", (ability, move) => {
    const all = writes(
      HURT,
      `|move|p2a: Tyranitar|${move}|p1a: Dugtrio`,
      `|-heal|p1a: Dugtrio|85/100|[from] ability: ${ability}|[of] p2a: Tyranitar`,
    )
    expect(writtenAt(all, 2)).toEqual(
      popup(
        DUGTRIO,
        cmd('SC_EFFECT_BY_POS', NEAR.pos, NUMBERS.flow.recoverEffect),
        cmd('SC_OP_ADD_HP', DUGTRIO, 25),
        cmd('SC_UPDATE_HP_GAUGE', DUGTRIO),
        set('absorbHeal', DUGTRIO),
      ),
    )
  })

  it.each([
    ['Water Absorb', 'Surf'],
    ['Volt Absorb', 'Thunderbolt'],
  ])("%s at full HP plays the pop-up and the doesn't-affect line", (ability, move) => {
    const all = writes(
      `|move|p2a: Tyranitar|${move}|p1a: Dugtrio`,
      `|-immune|p1a: Dugtrio|[from] ability: ${ability}`,
    )
    expect(writtenAt(all, 1)).toEqual(popup(DUGTRIO, set('noEffect', DUGTRIO)))
  })

  it('writes nothing for a heal no move on its holder brings, or by another ability', () => {
    const all = writes(
      HURT,
      '|-heal|p1a: Dugtrio|85/100|[from] ability: Water Absorb',
      '|move|p2a: Tyranitar|Surf|p1a: Dugtrio',
      '|-heal|p1a: Dugtrio|95/100|[from] ability: Rain Dish',
      '|move|p2a: Tyranitar|Surf|p1a: Dugtrio',
      '|-immune|p1a: Dugtrio|[from] ability: Levitate',
    )
    expect([1, 3, 5].map((at) => writtenAt(all, at))).toEqual([undefined, undefined, undefined])
  })
})

/** ServerDisplay_StatChange's raise by one of `stat`. */
const raise = (stat: string) => {
  const args = [DUGTRIO, constant(stat), 1]
  return [
    { command: 'SC_OP_RAISE_STAT_STAGE', args },
    { command: 'SC_STAT_UP_EFFECT', args },
    set('statRose', ...args),
  ]
}

// Scene: Surf into Storm Drain: CommonTypeNoEffectRankUp pushes BTL_HANDLER_STAT_CHANGE with the
// pop-up, so BattleHandler_StatChange opens it, raises the stat through ServerDisplay_StatChange
// and closes it; at the stat's limit it pushes the pop-up message with the doesn't-affect line.
describe('an absorbing raise', () => {
  it.each([
    ['Storm Drain', 'Surf', 'spa', 'BATTLEMON_SP_ATTACK_STAGE'],
    ['Lightning Rod', 'Thunderbolt', 'spa', 'BATTLEMON_SP_ATTACK_STAGE'],
    ['Motor Drive', 'Thunderbolt', 'spe', 'BATTLEMON_SPEED_STAGE'],
    ['Sap Sipper', 'Energy Ball', 'atk', 'BATTLEMON_ATTACK_STAGE'],
  ])("%s's raise plays inside the pop-up", (ability, move, stat, stage) => {
    const all = writes(
      `|move|p2a: Tyranitar|${move}|p1a: Dugtrio`,
      `|-ability|p1a: Dugtrio|${ability}|boost`,
      `|-boost|p1a: Dugtrio|${stat}|1`,
    )
    expect(writtenAt(all, 1)).toEqual([cmd('SC_ABILITY_POPUP_IN', DUGTRIO)])
    expect(writtenAt(all, 2)).toEqual([...raise(stage), cmd('SC_ABILITY_POPUP_OUT', DUGTRIO)])
  })

  it("Storm Drain at the limit plays the pop-up and the doesn't-affect line", () => {
    const all = writes(
      '|move|p2a: Tyranitar|Surf|p1a: Dugtrio',
      '|-immune|p1a: Dugtrio|[from] ability: Storm Drain',
    )
    expect(writtenAt(all, 1)).toEqual(popup(DUGTRIO, set('noEffect', DUGTRIO)))
  })

  it('leaves a raise with no absorbing ability before it, and an ability of no move', () => {
    const all = writes(
      '|-ability|p1a: Dugtrio|Storm Drain|boost',
      '|-boost|p1a: Dugtrio|spa|1',
      '|move|p1a: Dugtrio|Swords Dance|p1a: Dugtrio',
      '|-boost|p1a: Dugtrio|atk|2',
    )
    expect([0, 1, 3].map((at) => writtenAt(all, at))).toEqual([undefined, undefined, undefined])
  })
})

// Scene: Fire Blast into Flash Fire: HandlerFlashFireCheckNoEffect opens the pop-up, sets its
// line and the condition flag (BTL_HANDLER_SET_CONTINUE_FLAG), and closes it; with the flag set
// already it sets the doesn't-affect line instead.
describe('Flash Fire', () => {
  it('plays the pop-up, its line and the flag, then the doesn’t-affect line a second time', () => {
    const all = writes(
      '|move|p2a: Tyranitar|Fire Blast|p1a: Dugtrio',
      '|-start|p1a: Dugtrio|ability: Flash Fire',
      '|move|p2a: Tyranitar|Fire Blast|p1a: Dugtrio',
      '|-immune|p1a: Dugtrio|[from] ability: Flash Fire',
    )
    expect(writtenAt(all, 1)).toEqual(
      popup(
        DUGTRIO,
        set('flashFire', DUGTRIO),
        cmd('SC_OP_SET_CONDITION_FLAG', DUGTRIO, NUMBERS.effects.flashFireFlag),
      ),
    )
    expect(writtenAt(all, 3)).toEqual(popup(DUGTRIO, set('noEffect', DUGTRIO)))
  })
})

const GASTRODON_IN = '|switch|p1a: Gastrodon|Gastrodon, F|100/100'

// Scene: Trick into Sticky Hold: HandlerStickyHoldNoEffect takes Trick and Switcheroo alone, and
// pushes a pop-up message with the doesn't-affect line. Showdown logs the immunity with no cause
// (Trick's onTryImmunity), so the target's species must be one that can hold Sticky Hold.
describe('Sticky Hold against Trick', () => {
  it.each(['Trick', 'Switcheroo'])('%s into Sticky Hold plays the pop-up and its line', (move) => {
    const all = writes(
      GASTRODON_IN,
      `|move|p2a: Tyranitar|${move}|p1a: Gastrodon`,
      '|-immune|p1a: Gastrodon',
    )
    // The line names no ability, so the pop-up's command does (#272).
    const [open, ...rest] = popup(GASTRODON, set('noEffect', GASTRODON))
    expect(writtenAt(all, 2)).toEqual([{ ...open, ability: gen5Ability('Sticky Hold') }, ...rest])
  })

  it('leaves an immunity to Trick of a Pokémon that cannot hold Sticky Hold', () => {
    const all = writes('|move|p2a: Tyranitar|Trick|p1a: Dugtrio', '|-immune|p1a: Dugtrio')
    expect(writtenAt(all, 1)).toBeUndefined()
  })
})

// Scene: Knock Off on Sticky Hold is no no-effect: its hit plays, and HandlerStickyHoldReaction
// (BTL_EVENT_ITEM_SET_FAILED) pushes a pop-up message with the line that the item cannot be
// stolen. Showdown logs the block as `-activate|…|ability: Sticky Hold`.
describe('Sticky Hold against Knock Off', () => {
  it("Knock Off's hit on Sticky Hold plays, then the pop-up and the line that the item cannot be stolen", () => {
    const { actions } = writeScript(
      scriptOf(
        '|turn|1',
        '|move|p2a: Tyranitar|Knock Off|p1a: Dugtrio',
        '|-damage|p1a: Dugtrio|80/100',
        '|-activate|p1a: Dugtrio|ability: Sticky Hold',
      ),
      NUMBERS,
    )
    const commands = actions.flat().flatMap((event) => event.commands)
    expect(commands.map((one) => one.command)).toEqual([
      'SC_MOVE_MSG',
      'SC_MOVE_ANIM',
      'SC_OP_SUBTRACT_HP',
      'SC_DAMAGE_PLURAL',
      'SC_ABILITY_POPUP_IN',
      'SC_MSG_SET',
      'SC_ABILITY_POPUP_OUT',
    ])
    expect(commands.at(-2)).toEqual(set('itemCannotBeStolen', DUGTRIO))
  })

  it('leaves a Sticky Hold block that follows no Knock Off', () => {
    const all = writes('|-activate|p1a: Dugtrio|ability: Sticky Hold')
    expect(writtenAt(all, 0)).toBeUndefined()
  })
})
