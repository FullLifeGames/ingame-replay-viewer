import { describe, expect, it } from 'vitest'

import { unplayedDetail } from '../../script/details.ts'
import { gen5ScriptOf, NEXT } from '../../script/testing.ts'
import { writeScript } from './moves.ts'
import { gen5Move } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import { cmd, FAR, recall, sendIn } from './switch-testing.ts'

// A move whose line carries `[from]` but that no other move called (#141, #159): Pursuit on a
// switch names itself, and a locked move's next turn and a two-turn move's release name
// `lockedmove`. Each plays as a first use, the release with its own look, and so does a move
// that Sleep Talk calls (#162); a move another caller calls still waits whole. The battle of
// REPLAY_NUMBERS: Alice's Dugtrio, mon ID 40 at position 0, meets Bob's Tyranitar, mon ID 10 at
// position 1.

const DUGTRIO = 40
const TYRANITAR = 10

/** The fallbacks of the short log `|turn|1` and `lines`, and the commands of the action that
 * opens at each of `lines`, by its index there. */
function written(...lines: string[]) {
  const { actions, fallbacks } = writeScript(gen5ScriptOf('|turn|1', ...lines), NUMBERS)
  const opening = (index: number) =>
    actions.find(([first]) => first?.line === NEXT + 1 + index)?.flatMap((event) => event.commands)
  return { opening, fallbacks }
}

// Scene: Latios switches out, and Scizor's Pursuit hits it first (census replay
// smogtours-gen5ou-996448, lines 74 to 79, rewritten for Dugtrio and Tyranitar).
// ServerControl_ChangePokemon puts the recall line (ServerDisplay_RecallMessage);
// ServerControl_SwitchOut then runs the Pursuit's action through ActionOrder_InterruptProc, a
// whole ServerControl_Fight, and recalls the Pokémon only if it still stands.
describe('Pursuit on a switch', () => {
  const PURSUED = [
    '|-activate|p2a: Tyranitar|move: Pursuit',
    '|move|p1a: Dugtrio|Pursuit|p2a: Tyranitar|[from] Pursuit',
  ]
  const RECALL_LINE = cmd('SC_RECALL_MSG', FAR.client, TYRANITAR)

  it('puts the recall line first, then the move line and look', () => {
    const { opening, fallbacks } = written(
      ...PURSUED,
      '|-damage|p2a: Tyranitar|60/100',
      '|switch|p2a: Blissey|Blissey, F|100/100',
    )
    expect(fallbacks).toEqual([])
    expect(opening(0)).toEqual([RECALL_LINE])
    expect(opening(1)?.slice(0, 2)).toEqual([
      { command: 'SC_MOVE_MSG', args: [DUGTRIO, gen5Move('Pursuit')] },
      { command: 'SC_MOVE_ANIM', args: [0, 1, gen5Move('Pursuit'), 0] },
    ])
  })

  it('recalls the Pokémon that stands with no second recall line', () => {
    const { opening } = written(
      ...PURSUED,
      '|-damage|p2a: Tyranitar|60/100',
      '|switch|p2a: Blissey|Blissey, F|100/100',
      '|turn|2',
      '|switch|p2a: Tyranitar|Tyranitar, M|60/100',
    )
    expect(opening(3)).toEqual([...recall(FAR, TYRANITAR).slice(1), ...sendIn(FAR, 1, 1)])
    // The next switch by choice says its line again.
    expect(opening(5)?.[0]?.command).toBe('SC_RECALL_MSG')
  })

  it('sends the next Pokémon in alone after a Pokémon that fainted', () => {
    const { opening, fallbacks } = written(
      ...PURSUED,
      '|-damage|p2a: Tyranitar|0 fnt',
      '|faint|p2a: Tyranitar',
      '|switch|p2a: Blissey|Blissey, F|100/100',
    )
    expect(fallbacks).toEqual([])
    expect(opening(0)).toEqual([RECALL_LINE])
    expect(opening(4)).toEqual(sendIn(FAR, 1, 1))
  })

  // Scene: Zoroark leaves under Tyranitar's disguise, and Pursuit breaks it: the log then names the
  // real Pokémon as the one that leaves, and the game holds the disguise's.
  it('says the recall line once for a disguise that the Pursuit breaks', () => {
    const { opening } = written(
      ...PURSUED,
      '|-damage|p2a: Tyranitar|60/100',
      '|replace|p2a: Zoroark|Zoroark, M',
      '|-end|p2a: Zoroark|Illusion',
      '|switch|p2a: Blissey|Blissey, F|100/100',
    )
    expect(opening(5)?.[0]?.command).toBe('SC_RECALL')
  })

  // Scene: Tyranitar's U-turn hits first and Dugtrio's Pursuit catches it as it leaves. The
  // went-back line comes first instead of the recall line (#195, self-switch.test.ts).
  it('says no recall line for a Pokémon that its own move takes out', () => {
    const { opening } = written(
      '|move|p2a: Tyranitar|U-turn|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|60/100',
      ...PURSUED,
      '|-damage|p2a: Tyranitar|60/100',
      '|switch|p2a: Blissey|Blissey, F|100/100|[from] U-turn',
    )
    expect(opening(0)).not.toContainEqual(RECALL_LINE)
  })
})

// Scene: Dragonite's Outrage goes on a second turn (census replay smogtours-gen5ou-996448, line
// 210). The client sets the locked move as the turn's fight action, and ServerControl_Fight runs
// it as any move: no called move, and ServerDisplay_MoveMessage puts the move's own line.
describe("a locked move's next turn", () => {
  it('writes what the first turn wrote, and lists no fallback', () => {
    const { opening, fallbacks } = written(
      '|move|p1a: Dugtrio|Outrage|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|70/100',
      '|turn|2',
      '|move|p1a: Dugtrio|Outrage|p2a: Tyranitar|[from] lockedmove',
      '|-damage|p2a: Tyranitar|40/100',
    )
    expect(fallbacks).toEqual([])
    expect(opening(3)).toEqual(opening(0))
    expect(opening(0)?.[0]).toEqual({
      command: 'SC_MOVE_MSG',
      args: [DUGTRIO, gen5Move('Outrage')],
    })
  })
})

// Scene: Dugtrio digs, and comes up a turn later. The simulator marks the release with the same
// `[from] lockedmove` as a locked move's turn (the twoturnmove condition's onLockMove).
// AutoSelectAction sets the charged move as the turn's fight action, ServerControl_CheckChargeTurn
// sets the release's look, which ServerControl_PutMoveAnimation sends, and ServerControl_Fight
// ends with the user shown (SC_SET_MON_VISIBLE).
describe("a two-turn move's release", () => {
  const CHARGE_TURN = (move: string, from = '') => [
    `|move|p1a: Dugtrio|${move}||${from}[still]`,
    `|-prepare|p1a: Dugtrio|${move}`,
    '|turn|2',
  ]
  const SHOWN = cmd('SC_SET_MON_VISIBLE', DUGTRIO, 0)
  const released = (move: string) => [
    cmd('SC_MOVE_MSG', DUGTRIO, gen5Move(move)),
    cmd('SC_MOVE_ANIM', 0, 1, gen5Move(move), NUMBERS.flow.chargeRelease),
  ]

  it.each(['Dig', 'Solar Beam'])('plays %s with the release look and the user shown', (move) => {
    const { opening, fallbacks } = written(
      ...CHARGE_TURN(move),
      `|move|p1a: Dugtrio|${move}|p2a: Tyranitar|[from] lockedmove`,
      '|-damage|p2a: Tyranitar|40/100',
    )
    expect(fallbacks.filter((one) => one.line > NEXT + 3)).toEqual([])
    expect(opening(3)?.slice(0, 2)).toEqual(released(move))
    expect(
      opening(3)
        ?.map((one) => one.command)
        .slice(2),
    ).toEqual(['SC_OP_SUBTRACT_HP', 'SC_DAMAGE_PLURAL', 'SC_SET_MON_VISIBLE'])
    expect(opening(3)?.at(-1)).toEqual(SHOWN)
  })

  it('shows the user after a release that misses, which has no look', () => {
    const { opening } = written(
      ...CHARGE_TURN('Dig'),
      '|move|p1a: Dugtrio|Dig|p2a: Tyranitar|[from] lockedmove|[miss]',
      '|-miss|p1a: Dugtrio|p2a: Tyranitar',
    )
    expect(opening(3)?.map((one) => one.command)).toEqual([
      'SC_MOVE_MSG',
      'SC_MSG_SET',
      'SC_SET_MON_VISIBLE',
    ])
  })

  // Scene: Metronome calls Dig. The charge turn is a called move; BattleMon_SetPrevMove keeps the
  // move called, so the release is Dig's own fight action.
  it('holds the charge turn of a called move, and plays its release', () => {
    const { opening, fallbacks } = written(
      ...CHARGE_TURN('Dig', '[from] move: Metronome|'),
      '|move|p1a: Dugtrio|Dig|p2a: Tyranitar|[from] lockedmove',
    )
    expect(fallbacks[0]).toEqual({
      line: NEXT + 1,
      kind: 'unplayed',
      event: 'move',
      cause: 'a called move',
      detail: unplayedDetail('calledMove', 'Metronome'),
    })
    expect(opening(3)).toEqual([...released('Dig'), SHOWN])
  })
})

// Scene: Dugtrio, asleep, uses Sleep Talk, and it calls one of Dugtrio's moves (census replay
// smogtours-gen2ou-993907, lines 72 to 76, 220 to 224, 358 to 360, 381 to 382 and 565 to 566,
// rewritten for Dugtrio and Tyranitar). Sleep Talk's own action puts its line and look;
// ServerControl_Fight's delegate branch then puts the called move's line through
// ServerDisplay_MoveMessage (HandlerSleepTalk sets no message of its own) and runs
// ServerControl_ExecuteMove as for any move. So the called move writes what its first use writes.
describe('a move that Sleep Talk calls', () => {
  const SLEEP_TALK = '|move|p1a: Dugtrio|Sleep Talk|p1a: Dugtrio'
  const ASLEEP = ['|-status|p1a: Dugtrio|slp', '|turn|2', '|cant|p1a: Dugtrio|slp']
  /** The commands of `move` and `after` as Dugtrio's own use, and as Sleep Talk's call. */
  const both = (move: string, after: string[], by = 'Sleep Talk') => {
    const own = written(...ASLEEP, move, ...after)
    const called = written(...ASLEEP, SLEEP_TALK, `${move}|[from] move: ${by}`, ...after)
    return { own: own.opening(3), called: called.opening(4), fallbacks: called.fallbacks }
  }

  it('plays the called move as a first use, with its line, look and hit', () => {
    const { own, called, fallbacks } = both('|move|p1a: Dugtrio|Hidden Power|p2a: Tyranitar', [
      '|-supereffective|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|28/100',
    ])
    expect(fallbacks).toEqual([])
    expect(called?.slice(0, 2)).toEqual([
      cmd('SC_MOVE_MSG', DUGTRIO, gen5Move('Hidden Power')),
      cmd('SC_MOVE_ANIM', 0, 1, gen5Move('Hidden Power'), 0),
    ])
    expect(called).toEqual(own)
  })

  it('plays a called Rest with its sleep and its silent heal', () => {
    const { own, called, fallbacks } = both('|move|p1a: Dugtrio|Rest|p1a: Dugtrio', [
      '|-status|p1a: Dugtrio|slp|[from] move: Rest',
      '|-heal|p1a: Dugtrio|100/100 slp|[silent]',
    ])
    expect(fallbacks).toEqual([])
    expect(called?.[0]).toEqual(cmd('SC_MOVE_MSG', DUGTRIO, gen5Move('Rest')))
    expect(called).toEqual(own)
  })

  // Scene: Dugtrio, hurt and asleep, has Sleep Talk call Recover (#195, R29). The heal has no
  // `[from]` of its own, and ServerControl_SimpleRecover plays it as a first use's, with its line.
  it('plays a called Recover with its heal and its line', () => {
    const hurt = '|-damage|p1a: Dugtrio|50/100'
    const recover = '|move|p1a: Dugtrio|Recover|p1a: Dugtrio'
    const heal = '|-heal|p1a: Dugtrio|100/100'
    const own = written(hurt, ...ASLEEP, recover, heal)
    const called = written(hurt, ...ASLEEP, SLEEP_TALK, `${recover}|[from] move: Sleep Talk`, heal)
    // The hurt line stands alone and is no row of the call's own: one row, the first line.
    expect(called.fallbacks.map(({ line }) => line)).toEqual([NEXT + 1])
    expect(own.fallbacks.map(({ line }) => line)).toEqual([NEXT + 1])
    const healed = called.opening(5)
    expect(healed?.map(({ command }) => command)).toContain('SC_OP_ADD_HP')
    expect(healed).toEqual(own.opening(4))
  })

  it.each([
    [
      'a miss',
      '|move|p1a: Dugtrio|Thunder|p2a: Tyranitar|[miss]',
      '|-miss|p1a: Dugtrio|p2a: Tyranitar',
    ],
    ['an immunity', '|move|p1a: Dugtrio|Double-Edge|p2a: Tyranitar', '|-immune|p2a: Tyranitar'],
    ['a failure', '|move|p1a: Dugtrio|Rest|p1a: Dugtrio', '|-fail|p1a: Dugtrio'],
  ])('plays %s as a first use plays it', (_, move, after) => {
    const { own, called, fallbacks } = both(move, [after])
    expect(fallbacks).toEqual([])
    expect(called).toEqual(own)
  })

  // Scene: Sleep Talk calls Rock Blast, which hits twice (invented). DamageMultiHit runs in
  // ServerControl_ExecuteMove whatever put the move there, so the hits play as a first use's.
  it('plays a called multi-hit move as a first use', () => {
    const { own, called, fallbacks } = both('|move|p1a: Dugtrio|Rock Blast|p2a: Tyranitar', [
      '|-damage|p2a: Tyranitar|80/100',
      '|-damage|p2a: Tyranitar|60/100',
      '|-hitcount|p2a: Tyranitar|2',
    ])
    expect(fallbacks).toEqual([])
    expect(called).toEqual(own)
  })

  // Scene: Copycat calls Hidden Power (invented). Only Sleep Talk's call plays (#162, J2).
  it('holds a move that another caller calls, with the words of today', () => {
    const lines = [
      '|move|p1a: Dugtrio|Copycat|p1a: Dugtrio',
      '|move|p1a: Dugtrio|Hidden Power|p2a: Tyranitar|[from] move: Copycat',
    ]
    const { fallbacks } = written(...lines, '|-damage|p2a: Tyranitar|28/100')
    const unplayed = { kind: 'unplayed', cause: 'a called move' }
    expect(fallbacks).toEqual([
      {
        ...unplayed,
        line: NEXT + 2,
        event: 'move',
        detail: unplayedDetail('calledMove', 'Copycat'),
      },
      { ...unplayed, line: NEXT + 3, event: 'damage', detail: unplayedDetail('called', 'Copycat') },
    ])
  })
})
