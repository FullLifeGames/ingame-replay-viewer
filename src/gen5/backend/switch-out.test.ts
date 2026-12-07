import { describe, expect, it } from 'vitest'

import { NEXT, replayScript, scriptOf } from '../../script/testing.ts'
import { writeScript } from './moves.ts'
import { buildGen5Replay } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import { setConditionOp } from './status.ts'
import { cmd, FAR, known, sendIn, SWITCH_OUT, writtenAt } from './switch-testing.ts'

// The invented battle of switch-testing.ts: Tyranitar, mon ID 10, leads for Bob at position 1,
// and Skarmory, 11, comes in for it.
const NONE = known(NUMBERS.battle.constants.CONDITION_NONE, 'CONDITION_NONE')
const TOXIC = ['|move|p1a: Dugtrio|Toxic|p2a: Tyranitar', '|-status|p2a: Tyranitar|tox', '|turn|2']
const CURE = '|-curestatus|p2a: Tyranitar|tox|[from] ability: Natural Cure|[silent]'
const SKARMORY_IN = '|switch|p2a: Skarmory|Skarmory, M|100/100'

/** ServerControl_SwitchOutCore with Natural Cure's two ops inside it. */
const curedOut = [
  cmd('SC_RECALL', FAR.pos, SWITCH_OUT),
  cmd('SC_OP_CURE_CONDITION', 10),
  cmd('SC_SET_GAUGE_STATUS', 10, NONE),
  cmd('SC_OP_CLEAR_FOR_SWITCH', 10),
]

// Scene: Tyranitar, badly poisoned, goes back to Bob, and Natural Cure cures it as it leaves.
// HandlerNaturalCure runs at BTL_EVENT_SWITCH_OUT, which ServerControl_SwitchOutCore fires after
// SC_RECALL; Showdown logs the cure before the switch line.
describe('Natural Cure as its Pokémon leaves', () => {
  it('plays the cure after the recall, inside the switch, and nothing of its own', () => {
    const lines = [...TOXIC, CURE, SKARMORY_IN]
    expect(writtenAt(5, ...lines).commands).toEqual([
      cmd('SC_RECALL_MSG', FAR.client, 10),
      ...curedOut,
      ...sendIn(FAR, 1, 2),
    ])
    expect(writtenAt(4, ...lines).commands).toEqual([])
  })

  it('plays the cure after the recall of a U-turn too', () => {
    const lines = [
      ...TOXIC,
      '|move|p2a: Tyranitar|U-turn|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|80/100',
      CURE,
      `${SKARMORY_IN}|[from] U-turn`,
    ]
    expect(writtenAt(7, ...lines).commands.slice(1, 5)).toEqual(curedOut)
  })

  it('shows the cure’s line in the switch’s block, first', () => {
    const script = scriptOf('|turn|1', ...TOXIC, CURE, SKARMORY_IN)
    const [cure, switchIn] = script.events
      .filter((one) => ['cureStatus', 'switchIn'].includes(one.kind))
      .slice(-2)
    const blocks = buildGen5Replay(script, NUMBERS, 'gen5ou-1').blocks.filter((block) =>
      block.lines.includes(switchIn?.line ?? -1),
    )
    expect(blocks[0]?.lines).toEqual([cure?.line, switchIn?.line])
  })

  // gen5ou-2718717830's turn 4 opens with Blissey's Natural Cure before Ninetales comes in.
  it('plays Blissey’s Natural Cure after its recall in the switch’s block', () => {
    const script = replayScript('gen5ou-2718717830')
    const at = script.events.findIndex(
      (one) => one.kind === 'cureStatus' && one.cause?.name === 'Natural Cure',
    )
    const [cure, switchIn] = [script.events[at], script.events[at + 1]]
    const { blocks } = buildGen5Replay(script, NUMBERS, 'gen5ou-1')
    expect(blocks.filter((block) => block.lines.includes(cure?.line ?? -1))).toHaveLength(1)
    const block = blocks.find((one) => one.lines.includes(cure?.line ?? -1))
    expect(block?.lines.slice(0, 2)).toEqual([cure?.line, switchIn?.line])
    const names = block?.commands.map((one) => one.command) ?? []
    expect(names.slice(0, 4)).toEqual([
      'SC_RECALL_MSG',
      'SC_RECALL',
      'SC_OP_CURE_CONDITION',
      'SC_SET_GAUGE_STATUS',
    ])
  })
})

// Scene: Tyranitar, badly poisoned in a Gen 2 battle, goes back to Bob and comes in again (the
// shape of census replay gen2ou-2717954053). Gen 1 and 2 turn bad poison into poison on a switch,
// and the log names `psn` at the send-in; Black 2 keeps bad poison. The game's Pokémon then holds
// another status than the log's, so the send-in sets the log's, with no disguise on the field
// (#162, G3).
describe('a status that the log changes at a send-in', () => {
  it('sets the poison of a Gen 2 Pokémon that left badly poisoned', () => {
    const lines = [
      ...TOXIC,
      SKARMORY_IN,
      '|turn|3',
      '|switch|p2a: Tyranitar|Tyranitar, M|100/100 psn',
    ]
    const script = { ...scriptOf('|turn|1', ...lines), gen: 2 }
    const { actions } = writeScript(script, NUMBERS)
    const commands = actions.flat().flatMap((one) => (one.line === NEXT + 6 ? one.commands : []))
    const poison = setConditionOp({ numbers: NUMBERS }, 10, 'psn')
    expect(commands.slice(-4)).toEqual([poison, ...sendIn(FAR, 1, 3)])
  })
})
