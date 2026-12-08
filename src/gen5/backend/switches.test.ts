import { describe, expect, it } from 'vitest'

import { DOUBLES_NEXT, doublesScriptOf, NEXT, scriptOf } from '../../script/testing.ts'
import { writeScript } from './moves.ts'
import { buildGen5Replay } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import { NO_LINE, SHOW_LINE } from './switch-out.ts'
import {
  cmd,
  DRAG,
  FAR,
  known,
  NEAR,
  recall,
  said,
  sendIn,
  SKARMORY_IN,
  SWITCH_OUT,
  writtenAt,
} from './switch-testing.ts'

// The invented battle of switch-testing.ts: Dugtrio, mon ID 40, leads for Alice at position 0,
// Tyranitar, mon ID 10, for Bob at position 1.

// Scene: a trainer calls a Pokémon back and sends another out, as ServerControl_ChangePokemon
// does: the recall line, the recall and the switch's clearing, then the send-in with its line.
describe('a switch by choice', () => {
  it('calls the near lead back and sends Skarmory in from its party slot', () => {
    expect(writtenAt(1, SKARMORY_IN)).toEqual({
      commands: [...recall(NEAR, 40), ...sendIn(NEAR, 1, 1)],
      fallbacks: [],
    })
  })

  it('calls the far lead back and sends Skarmory in, with the turn of the log', () => {
    expect(writtenAt(2, '|turn|2', '|switch|p2a: Skarmory|Skarmory, M|100/100')).toEqual({
      commands: [...recall(FAR, 10), ...sendIn(FAR, 1, 2)],
      fallbacks: [],
    })
  })
})

// Scene: Tyranitar drags Dugtrio out, as ServerControl_ForceSwitchCore does: the recall with the
// drag's effect and no line, the send-in without its line, then the drag's line (lane plan D4).
// Roar and Whirlwind pass ServerControl_ForceSwitch's effect; Dragon Tail and Circle Throw their
// own, which HandlerCircleThrow puts (#142).
describe('a drag', () => {
  const DRAG_IN = '|drag|p1a: Skarmory|Skarmory, M|100/100'
  const dragged = (effect: number) => [
    cmd('SC_RECALL', NEAR.pos, effect),
    cmd('SC_OP_CLEAR_FOR_SWITCH', 40),
    ...sendIn(NEAR, 1, 1, NO_LINE),
    said('draggedOut', 41),
  ]

  it('plays a drag by Roar with nothing listed', () => {
    expect(writtenAt(2, '|move|p2a: Tyranitar|Roar|p1a: Dugtrio', DRAG_IN)).toEqual({
      commands: dragged(DRAG),
      fallbacks: [],
    })
  })

  it.each([
    ['Dragon Tail', known(NUMBERS.flow.dragEffects.MOVE_DRAGON_TAIL, 'MOVE_DRAGON_TAIL')],
    ['Circle Throw', known(NUMBERS.flow.dragEffects.MOVE_CIRCLE_THROW, 'MOVE_CIRCLE_THROW')],
  ])('plays a drag by %s with its own effect and nothing listed', (move, effect) => {
    const lines = [`|move|p2a: Tyranitar|${move}|p1a: Dugtrio`, '|-damage|p1a: Dugtrio|80/100']
    expect(writtenAt(3, ...lines, DRAG_IN)).toEqual({ commands: dragged(effect), fallbacks: [] })
  })

  // Scene: Dugtrio's Tackle meets Tyranitar's Red Card, which drags Dugtrio out (#159).
  // HandlerRedCard passes the effect HandlerCircleThrow passes for Dragon Tail.
  const RED_CARD = [
    '|move|p1a: Dugtrio|Tackle|p2a: Tyranitar',
    '|-damage|p2a: Tyranitar|80/100',
    '|-enditem|p2a: Tyranitar|Red Card|[of] p1a: Dugtrio',
  ]
  it('plays a drag by Red Card with Dragon Tail’s effect and nothing listed', () => {
    const effect = known(NUMBERS.flow.dragEffects.MOVE_DRAGON_TAIL, 'MOVE_DRAGON_TAIL')
    expect(writtenAt(4, ...RED_CARD, DRAG_IN)).toEqual({ commands: dragged(effect), fallbacks: [] })
  })

  // Scene: an ingrained Dugtrio stays after the Red Card, and Roar drags it out a turn later.
  it('plays a later drag by Roar with Roar’s effect', () => {
    const roar = ['|turn|2', '|move|p2a: Tyranitar|Roar|p1a: Dugtrio']
    const { commands, fallbacks } = writtenAt(6, ...RED_CARD, ...roar, DRAG_IN)
    expect(commands[0]).toEqual(cmd('SC_RECALL', NEAR.pos, DRAG))
    expect(fallbacks).toEqual([])
  })

  it('plays a drag after a move that forces no switch with Roar’s look, listed as plain', () => {
    const lines = ['|move|p2a: Tyranitar|Tackle|p1a: Dugtrio', '|-damage|p1a: Dugtrio|80/100']
    expect(writtenAt(3, ...lines, DRAG_IN)).toEqual({
      commands: dragged(DRAG),
      fallbacks: [
        {
          line: NEXT + 3,
          kind: 'plain',
          event: 'switchIn',
          detail: "a drag after Tackle shows Roar's look in place of its own",
        },
      ],
    })
  })

  it('lists a drag that no move came before as one with Roar’s look', () => {
    expect(writtenAt(1, DRAG_IN).fallbacks).toEqual([
      {
        line: NEXT + 1,
        kind: 'plain',
        event: 'switchIn',
        detail: "a drag shows Roar's look in place of its own",
      },
    ])
  })
})

// Scene: Dugtrio faints and Alice sends Skarmory into the empty place, as
// BtlServerFlow_RunFaintSwitch does: the send-in with its line and no recall.
describe('a send-in after a faint', () => {
  it('sends Skarmory in alone', () => {
    const lines = [
      '|move|p2a: Tyranitar|Earthquake|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|0 fnt',
      '|faint|p1a: Dugtrio',
      '|',
      '|upkeep',
      SKARMORY_IN,
    ]
    expect(writtenAt(6, ...lines).commands).toEqual(sendIn(NEAR, 1, 1))
  })
})

// Scene: Skarmory leaves at 60 and comes back at 93, as Regenerator brings it (lane plan D6):
// the game's HP follows the log's before the send-in, and the box draws at the send-out.
describe('a switch-in at another HP than it left with', () => {
  it('sends the HP op of the incoming Pokémon first', () => {
    const lines = [
      SKARMORY_IN,
      '|turn|2',
      '|move|p2a: Tyranitar|Rock Slide|p1a: Skarmory',
      '|-damage|p1a: Skarmory|60/100',
      '|turn|3',
      '|switch|p1a: Dugtrio|Dugtrio, M|100/100',
      '|turn|4',
      '|switch|p1a: Skarmory|Skarmory, M|93/100',
    ]
    expect(writtenAt(8, ...lines).commands).toEqual([
      ...recall(NEAR, 40),
      cmd('SC_OP_ADD_HP', 41, 33),
      ...sendIn(NEAR, 1, 4),
    ])
  })
})

// Scene: Alice sends in Skarmory (mon ID 41), then Gengar (42), then Dugtrio (40) again. Each
// send-in swaps the front with the incoming Pokémon's slot (BattleParty_Swap), so Dugtrio comes
// back from slot 1, where Skarmory's send-in put it.
describe('three swaps on one side', () => {
  const lines = [
    SKARMORY_IN,
    '|turn|2',
    '|switch|p1a: Gengar|Gengar, M|100/100',
    '|turn|3',
    '|switch|p1a: Dugtrio|Dugtrio, M|100/100',
  ]

  it('sends each in from its slot and calls back the Pokémon the last swap placed', () => {
    expect([1, 3, 5].map((at) => writtenAt(at, ...lines).commands)).toEqual([
      [...recall(NEAR, 40), ...sendIn(NEAR, 1, 1)],
      [...recall(NEAR, 41), ...sendIn(NEAR, 2, 2)],
      [...recall(NEAR, 42), ...sendIn(NEAR, 1, 3)],
    ])
  })
  it('keeps both parties’ order after each event for the run to compare with RAM', () => {
    const { orders } = writeScript(scriptOf('|turn|1', ...lines), NUMBERS)
    const after = (at: number) => orders.findLast((one) => one.line === NEXT + at)
    expect([1, 3, 5].map((at) => after(at)?.near)).toEqual([
      [41, 40, 42],
      [42, 40, 41],
      [40, 42, 41],
    ])
    expect(after(5)?.far).toEqual([10])
    expect(orders.map((one) => one.line)).toEqual(
      writeScript(scriptOf('|turn|1', ...lines), NUMBERS)
        .actions.flat()
        .map((event) => event.line),
    )
  })
})

// Scene: the six commands of a switch pack past the invented room of 0x20 bytes, so the switch
// splits between commands into two blocks, both of its line.
describe('a switch past the room of a block', () => {
  it('splits between commands', () => {
    const replay = buildGen5Replay(scriptOf('|turn|1', SKARMORY_IN), NUMBERS, 'gen5ou-1')
    const blocks = replay.blocks.filter((block) => block.lines.includes(NEXT + 1))
    expect(blocks.map((block) => block.lines)).toEqual([[NEXT + 1], [NEXT + 1]])
    expect(blocks.map((block) => block.commands)).toEqual([
      [...recall(NEAR, 40), ...sendIn(NEAR, 1, 1).slice(0, 2)],
      sendIn(NEAR, 1, 1).slice(2),
    ])
  })
})

// The invented double of replay.fixtures.ts: Alice's client 3 holds Dugtrio, mon ID 40, at
// position 1 (her left) and Skarmory, 41, at position 2 (her right); Gengar, 42, waits in slot 2.
// ServerControl_SwitchInCore and ServerControl_SwitchInFillSlot name the position index in the
// client, not the battle position (#167).
describe('a send-in of a double', () => {
  /** The commands of the event at `DOUBLES_NEXT + at` of a short double after `|turn|1`. */
  const doubleAt = (at: number, ...lines: string[]) =>
    writeScript(doublesScriptOf('|turn|1', ...lines), NUMBERS)
      .actions.flat()
      .flatMap((event) => (event.line === DOUBLES_NEXT + at ? event.commands : []))

  // Scene: as Jellicent comes into the left beside Abomasnow (gen5vgc2013-2715845058).
  it('recalls the left one at its position and names position index 0', () => {
    expect(doubleAt(1, '|switch|p1a: Gengar|Gengar, M|100/100')).toEqual([
      cmd('SC_RECALL_MSG', 3, 40),
      cmd('SC_RECALL', 1, SWITCH_OUT),
      cmd('SC_OP_CLEAR_FOR_SWITCH', 40),
      cmd('SC_OP_SETUP_ILLUSION', 3),
      cmd('SC_OP_SEND_IN', 3, 0, 2, 1),
      cmd('SC_SEND_OUT', 3, 0, 2, SHOW_LINE),
    ])
  })

  // Scene: a switch by choice into the right beside a Pokémon that stays in the left.
  it('recalls the right one at its position and names position index 1', () => {
    expect(doubleAt(1, '|switch|p1b: Gengar|Gengar, M|100/100')).toEqual([
      cmd('SC_RECALL_MSG', 3, 41),
      cmd('SC_RECALL', 2, SWITCH_OUT),
      cmd('SC_OP_CLEAR_FOR_SWITCH', 41),
      cmd('SC_OP_SETUP_ILLUSION', 3),
      cmd('SC_OP_SEND_IN', 3, 1, 2, 1),
      cmd('SC_SEND_OUT', 3, 1, 2, SHOW_LINE),
    ])
  })

  // Scene: as Articuno comes into the right after Abomasnow's faint there.
  it('sends a Pokémon into the right after a faint with position index 1', () => {
    const lines = ['|faint|p1b: Skarmory', '|upkeep', '|switch|p1b: Gengar|Gengar, M|100/100']
    expect(doubleAt(3, ...lines)).toEqual([
      cmd('SC_OP_SETUP_ILLUSION', 3),
      cmd('SC_OP_SEND_IN', 3, 1, 2, 1),
      cmd('SC_SEND_OUT', 3, 1, 2, SHOW_LINE),
    ])
  })
})
