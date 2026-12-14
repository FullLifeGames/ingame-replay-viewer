import { describe, expect, it } from 'vitest'

import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { lineId } from './lines.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import {
  cmd,
  NEAR,
  recall,
  said,
  sendIn,
  SKARMORY_IN,
  SWITCH_OUT,
  writtenAt,
} from './switch-testing.ts'

// The invented battle of switch-testing.ts: Alice's client 3 holds Dugtrio, mon ID 40, and Bob's
// client 2 holds Tyranitar, mon ID 10. Dugtrio's Mean Look traps Tyranitar (the shape of
// gen2ou-2718267553, where Misdreavus traps Skarmory and later leaves). When the trapper leaves
// or faints, ServerControl_ClearMonDependentEffects puts SC_OP_CURE_MON_DEPENDENT_CONDITIONS for
// each Pokémon that BtlFlowMonIter walks, by client and then by position, of those in place
// with HP left, and then SC_OP_REMOVE_FIELD_EFFECT_DEPEND_MON. Bob's client 2 walks before
// Alice's client 3. The faint's runs in ServerControl_CheckFainted after SC_FAINT, the
// switch-out's in ServerControl_SwitchOutCore before SC_OP_CLEAR_FOR_SWITCH.
const MEAN_LOOK = [
  '|move|p1a: Dugtrio|Mean Look|p2a: Tyranitar',
  '|-activate|p2a: Tyranitar|trapped',
]
const EARTHQUAKE = ['|move|p2a: Tyranitar|Earthquake|p1a: Dugtrio', '|-damage|p1a: Dugtrio|0 fnt']

/** SC_OP_CURE_MON_DEPENDENT_CONDITIONS for each of `others`, then
 * SC_OP_REMOVE_FIELD_EFFECT_DEPEND_MON, for `monId`. */
const cleared = (monId: number, ...others: number[]) => [
  ...others.map((other) => cmd('SC_OP_CURE_MON_DEPENDENT_CONDITIONS', other, monId)),
  cmd('SC_OP_REMOVE_FIELD_EFFECT_DEPEND_MON', monId),
]

describe('the clear when a trapper leaves', () => {
  it('cures each Pokémon in place, the trapper too, before the clear for the switch', () => {
    const lines = [...MEAN_LOOK, '|turn|2', SKARMORY_IN]
    expect(writtenAt(4, ...lines).commands).toEqual([
      cmd('SC_RECALL_MSG', NEAR.client, 40),
      cmd('SC_RECALL', NEAR.pos, SWITCH_OUT),
      ...cleared(40, 10, 40),
      cmd('SC_OP_CLEAR_FOR_SWITCH', 40),
      ...sendIn(NEAR, 1, 2),
    ])
  })

  it('leaves the pair out of a switch-out with no trap', () => {
    const lines = ['|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar', '|turn|2', SKARMORY_IN]
    expect(writtenAt(3, ...lines).commands).toEqual([...recall(NEAR, 40), ...sendIn(NEAR, 1, 2)])
  })

  it('leaves the pair out once the trapped Pokémon fainted', () => {
    const lines = [
      ...MEAN_LOOK,
      '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|0 fnt',
      '|faint|p2a: Tyranitar',
      '|switch|p2a: Skarmory|Skarmory, M|100/100',
      '|turn|2',
      SKARMORY_IN,
    ]
    expect(writtenAt(8, ...lines).commands.slice(0, 3)).toEqual(recall(NEAR, 40))
  })
})

describe('the clear when a trapper faints', () => {
  it('cures each other Pokémon in place after SC_FAINT', () => {
    const lines = [...MEAN_LOOK, ...EARTHQUAKE, '|faint|p1a: Dugtrio']
    expect(writtenAt(5, ...lines).commands).toEqual([
      said('fainted', 40),
      cmd('SC_FAINT', 40),
      ...cleared(40, 10),
    ])
  })

  it('clears after the faint at a count of 0 of Perish Song', () => {
    const count = GEN5_EFFECT_LINES.perishCount
    const command = count.bank === 'set' ? 'SC_MSG_SET' : 'SC_MSG_STD'
    const lines = [...MEAN_LOOK, '|turn|2', '|-start|p1a: Dugtrio|perish0', '|faint|p1a: Dugtrio']
    const commands = writtenAt(4, ...lines).commands
    expect(commands[0]).toEqual({
      command,
      message: lineId(NUMBERS.text, count),
      args: [40, 0],
    })
    expect(commands.slice(-4)).toEqual([
      said('fainted', 40),
      cmd('SC_FAINT', 40),
      ...cleared(40, 10),
    ])
    expect(writtenAt(5, ...lines).commands).toEqual([])
  })

  // ServerControl_CheckFainted runs the clear after the hit, and the fainted line waits for the count.
  it('clears at the last hit of a multi-hit that knocked the trapper out, once', () => {
    const lines = [
      ...MEAN_LOOK,
      '|move|p2a: Tyranitar|Rock Blast|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|30/100',
      '|-damage|p1a: Dugtrio|0 fnt',
      '|-hitcount|p1a: Dugtrio|2',
      '|faint|p1a: Dugtrio',
    ]
    expect(writtenAt(5, ...lines).commands.slice(-3)).toEqual([
      cmd('SC_FAINT', 40),
      ...cleared(40, 10),
    ])
    expect(writtenAt(6, ...lines).commands.slice(-1)).toEqual([said('fainted', 40)])
    expect(writtenAt(7, ...lines).commands).toEqual([])
  })

  it('leaves the pair out of the faint of a Pokémon that set no trap', () => {
    const lines = [...EARTHQUAKE, '|faint|p1a: Dugtrio']
    expect(writtenAt(3, ...lines).commands).toEqual([said('fainted', 40), cmd('SC_FAINT', 40)])
  })
})

// Scene: Dugtrio's Wrap holds Tyranitar, and the binder is called back or faints. Showdown lets the
// hold go in silence at the turn's end; the game cures it with the pair, as Mean Look's, since the
// bind's value names its binder (#202).
describe('the clear when a binder leaves or faints', () => {
  const WRAP = [
    '|move|p1a: Dugtrio|Wrap|p2a: Tyranitar',
    '|-damage|p2a: Tyranitar|90/100',
    '|-activate|p2a: Tyranitar|move: Wrap|[of] p1a: Dugtrio',
  ]
  const LET_GO = '|-end|p2a: Tyranitar|Wrap|[partiallytrapped]|[silent]'
  const pairs = (lines: string[]) =>
    lines
      .flatMap((_, at) => writtenAt(at + 1, ...lines).commands)
      .filter(({ command }) => command.endsWith('_DEPEND_MON') || command.includes('DEPENDENT'))

  it('cures the hold once as the binder is called back', () => {
    const lines = [...WRAP, '|turn|2', SKARMORY_IN, '|', LET_GO, '|upkeep', '|turn|3']
    expect(writtenAt(5, ...lines).commands).toEqual([
      cmd('SC_RECALL_MSG', NEAR.client, 40),
      cmd('SC_RECALL', NEAR.pos, SWITCH_OUT),
      ...cleared(40, 10, 40),
      cmd('SC_OP_CLEAR_FOR_SWITCH', 40),
      ...sendIn(NEAR, 1, 2),
    ])
    expect(pairs(lines)).toEqual(cleared(40, 10, 40))
  })

  it('cures the hold once as the binder faints', () => {
    const lines = [...WRAP, ...EARTHQUAKE, '|faint|p1a: Dugtrio', '|', LET_GO, '|upkeep']
    expect(writtenAt(6, ...lines).commands).toEqual([
      said('fainted', 40),
      cmd('SC_FAINT', 40),
      ...cleared(40, 10),
    ])
    expect(pairs(lines)).toEqual(cleared(40, 10))
  })

  it('lists the silent end as unplayed, which the pair played without its line', () => {
    const lines = [...WRAP, '|turn|2', SKARMORY_IN, '|', LET_GO, '|upkeep', '|turn|3']
    const { commands, fallbacks } = writtenAt(7, ...lines)
    expect(commands).toEqual([])
    expect(fallbacks).toEqual([expect.objectContaining({ kind: 'unplayed', event: 'effectEnd' })])
  })

  it('leaves the pair out once the hold ended', () => {
    const end = '|-end|p2a: Tyranitar|Wrap|[partiallytrapped]'
    const lines = [...WRAP, '|', end, '|upkeep', '|turn|2', SKARMORY_IN]
    expect(pairs(lines)).toEqual([])
  })

  it('keeps the trap of a Pokémon whose Wrap ended', () => {
    const end = '|-end|p2a: Tyranitar|Wrap|[partiallytrapped]'
    const lines = [...MEAN_LOOK, '|turn|2', ...WRAP, '|', end, '|upkeep', '|turn|3', SKARMORY_IN]
    expect(pairs(lines)).toEqual(cleared(40, 10, 40))
  })
})
