import { describe, expect, it } from 'vitest'
import { logLine } from '../../script/lines.ts'

import type { ScriptEvent } from '../../script/events.ts'
import { NEXT, scriptOf } from '../../script/testing.ts'
import type { PokemonRef } from '../../script/types.ts'
import { writeScript } from './moves.ts'
import { gen5Move } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// The invented battle of REPLAY_NUMBERS: Dugtrio, mon ID 40, at position 0; Tyranitar, mon ID
// 10, at position 1. Line NEXT is `|turn|1`.

/** What the short log `|turn|1` and `lines` writes: its commands by name and first argument, and
 * its fallbacks by kind, line and detail. */
function written(...lines: string[]) {
  const { actions, fallbacks } = writeScript(scriptOf('|turn|1', ...lines), NUMBERS)
  return {
    commands: actions.flatMap((action) =>
      action.flatMap((event) =>
        event.commands.map((one) => `${one.command} ${String(one.args[0] ?? '')}`),
      ),
    ),
    fallbacks: fallbacks.map((one) =>
      one.kind === 'unplayed' ? `${one.event} ${String(one.line - NEXT)} unplayed` : one.kind,
    ),
  }
}

// A turn whose first commands hold no line opens with the turn check's hide (turn-open.ts).
const HIDE = `SC_HIDE_MSG_WINDOW ${String(NUMBERS.effects.hideWindow)}`

// Scene: a move animates from its user's position to its target's, or to the user's own when
// the log names no target; the server leaves the animation out when the move does not land.
describe('a move that plays', () => {
  it('animates from the user to the target, the user’s own position when none is named', () => {
    const { actions } = writeScript(
      scriptOf('|turn|1', '|move|p2a: Tyranitar|Dragon Dance', '|move|p1a: Dugtrio|Swords Dance'),
      NUMBERS,
    )
    expect(actions.flat().flatMap((event) => event.commands)).toEqual([
      { command: 'SC_MOVE_MSG', args: [10, gen5Move('Dragon Dance')] },
      { command: 'SC_MOVE_ANIM', args: [1, 1, gen5Move('Dragon Dance'), 0] },
      { command: 'SC_MOVE_MSG', args: [40, gen5Move('Swords Dance')] },
      { command: 'SC_MOVE_ANIM', args: [0, 0, gen5Move('Swords Dance'), 0] },
    ])
  })

  it('leaves the animation out before a miss that the move line does not flag', () => {
    expect(
      written('|move|p2a: Tyranitar|Rock Slide|p1a: Dugtrio', '|-miss|p2a: Tyranitar|p1a: Dugtrio')
        .commands,
    ).toEqual(['SC_MOVE_MSG 10', 'SC_MSG_SET 40'])
  })

  // Showdown logs Detect's block as Protect's. Each block plays its line (#109, #225).
  it.each([
    ['Protect', ['SC_MOVE_MSG 10', 'SC_MSG_SET 40']],
    ['Quick Guard', ['SC_MOVE_MSG 10', 'SC_MSG_SET 40']],
    ['Wide Guard', ['SC_MOVE_MSG 10', 'SC_MSG_SET 40']],
  ])('leaves the animation out when %s blocks the move', (protection, commands) => {
    expect(
      written(
        '|move|p2a: Tyranitar|Rock Slide|p1a: Dugtrio',
        `|-activate|p1a: Dugtrio|move: ${protection}`,
      ).commands,
    ).toEqual(commands)
  })

  // Mist acts on the stat change, after the server chose the targets: no removal takes it.
  it('keeps the animation before a block by an effect that is no protection', () => {
    expect(
      written('|move|p2a: Tyranitar|Growl|p1a: Dugtrio', '|-activate|p1a: Dugtrio|move: Mist')
        .commands,
    ).toEqual(['SC_MOVE_MSG 10', 'SC_MOVE_ANIM 1'])
  })

  // An absorbing ability's handler at BTL_EVENT_CHECK_NO_EFFECT_3 takes the target out in
  // ServerControl_RemoveNoEffectTargets, so the reserved animation stays empty (absorb.ts).
  it.each([
    ['Surf', ['|-heal|p1a: Dugtrio|85/100|[from] ability: Water Absorb|[of] p2a: Tyranitar']],
    ['Surf', ['|-ability|p1a: Dugtrio|Storm Drain|boost', '|-boost|p1a: Dugtrio|spa|1']],
    ['Fire Blast', ['|-start|p1a: Dugtrio|ability: Flash Fire']],
  ])("%s into an absorbing ability's event plays no animation", (move, events) => {
    const hurt = '|-damage|p1a: Dugtrio|60/100|[from] Stealth Rock'
    const used = `|move|p2a: Tyranitar|${move}|p1a: Dugtrio`
    const { commands, fallbacks } = written(hurt, used, ...events)
    const at = commands.indexOf('SC_MOVE_MSG 10')
    expect(commands.slice(at, at + 2)).toEqual(['SC_MOVE_MSG 10', 'SC_ABILITY_POPUP_IN 40'])
    expect(fallbacks).toEqual([])
  })
})

// Scene: a move called by another and a multi-hit move with an item's event between its hits
// wait whole as unplayed; the bars of the hits still move, and the item's event plays by its
// module. A charge that a Power Herb skips and a look of its own wait the same way
// (charge.test.ts).
describe('an action that waits whole', () => {
  it('lists a called move and its hit as unplayed, and moves the bar silently', () => {
    expect(
      written(
        '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar|[from]move: Copycat',
        '|-damage|p2a: Tyranitar|60/100',
      ),
    ).toEqual({
      commands: [HIDE, 'SC_OP_SUBTRACT_HP 10', 'SC_UPDATE_HP_GAUGE 10'],
      fallbacks: ['move 1 unplayed', 'damage 2 unplayed'],
    })
  })

  it('lists a multi-hit move, its hits and the hit count as unplayed', () => {
    const lines = [
      '|move|p2a: Tyranitar|Rock Blast|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|80/100',
      '|-damage|p2a: Tyranitar|84/100|[from] item: Rocky Helmet|[of] p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|60/100',
      '|-hitcount|p1a: Dugtrio|2',
    ]
    expect(written(...lines)).toEqual({
      commands: [
        HIDE,
        'SC_OP_SUBTRACT_HP 40',
        'SC_UPDATE_HP_GAUGE 40',
        'SC_OP_SUBTRACT_HP 10',
        'SC_UPDATE_HP_GAUGE 10',
        'SC_MSG_SET 10',
        'SC_OP_SUBTRACT_HP 40',
        'SC_UPDATE_HP_GAUGE 40',
      ],
      fallbacks: ['move 1', 'damage 2', 'damage 4', 'hitCount 5'].map((at) => `${at} unplayed`),
    })
  })
})

// Scene: lines that the writer has no sequence for where they stand.
describe('an event that plays elsewhere', () => {
  it('lists a hit on the user, a failure and a miss outside a move, as unplayed', () => {
    expect(
      written(
        '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar',
        '|-damage|p1a: Dugtrio|90/100',
        '|turn|2',
        '|-fail|p1a: Dugtrio',
        '|-miss|p2a: Tyranitar',
      ),
    ).toEqual({
      commands: [
        'SC_MOVE_MSG 40',
        'SC_MOVE_ANIM 0',
        'SC_OP_SUBTRACT_HP 40',
        'SC_UPDATE_HP_GAUGE 40',
      ],
      fallbacks: ['damage 2 unplayed', 'fail 4 unplayed', 'miss 5 unplayed'],
    })
  })

  it('lists a miss and an immunity of another Pokémon than the target as unplayed', () => {
    expect(
      written(
        '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar',
        '|-immune|p1a: Dugtrio',
        '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar',
        '|-miss|p1a: Dugtrio|p1a: Dugtrio',
      ).fallbacks,
    ).toEqual(['immune 2 unplayed', 'miss 4 unplayed'])
  })
})

/** The script of the short log `|turn|1` and `lines`, with the event of log line `NEXT + at`
 * changed by hand into a line the log cannot hold. */
function handCast(
  at: number,
  change: Partial<Record<'who' | 'user', PokemonRef>>,
  ...lines: string[]
) {
  const script = scriptOf('|turn|1', ...lines)
  const events = script.events.map((event): ScriptEvent =>
    event.line === NEXT + at ? { ...event, ...change } : event,
  )
  return { ...script, events }
}

/** Bob sends in Skarmory, team index 1 of his side and so mon ID 11, then Tyranitar again. */
const BACK_AND_FORTH = [
  '|switch|p2a: Skarmory|Skarmory, M|100/100',
  '|turn|2',
  '|switch|p2a: Tyranitar|Tyranitar, M|100/100',
]

// Scene: the places follow each switch-in after the leads and each faint, in event order; an
// event that plays and names a Pokémon the game does not hold in place fails by name (lane plan
// D1).
describe('the Pokémon a switch-in sends in', () => {
  it('plays its Leftovers heal under its own mon ID, and its Stealth Rock hit in its switch-in’s action', () => {
    expect(
      written(
        '|switch|p2a: Skarmory|Skarmory, M|100/100',
        '|-damage|p2a: Skarmory|50/100|[from] Stealth Rock',
        '|turn|2',
        '|-heal|p2a: Skarmory|56/100|[from] item: Leftovers',
      ),
    ).toEqual({
      commands: [
        'SC_RECALL_MSG 2',
        'SC_RECALL 1',
        'SC_OP_CLEAR_FOR_SWITCH 10',
        'SC_OP_SETUP_ILLUSION 2',
        'SC_OP_SEND_IN 2',
        'SC_SEND_OUT 2',
        'SC_OP_SUBTRACT_HP 11',
        'SC_UPDATE_HP_GAUGE 11',
        'SC_MSG_SET 11',
        HIDE,
        'SC_USE_HELD_ITEM 11',
        'SC_EFFECT_BY_POS 1',
        'SC_OP_ADD_HP 11',
        'SC_UPDATE_HP_GAUGE 11',
        'SC_MSG_SET 11',
      ],
      fallbacks: [],
    })
  })

  it('refuses by name the Leftovers heal of a Pokémon the game holds on the bench', () => {
    const script = handCast(
      4,
      { who: { side: 'far', index: 1 } },
      ...BACK_AND_FORTH,
      '|-heal|p2a: Tyranitar|100/100|[from] item: Leftovers',
    )
    expect(() => writeScript(script, NUMBERS)).toThrow(
      new Error(
        `${logLine(NEXT + 4)}: the log names Skarmory, which the game does not hold in place`,
      ),
    )
  })

  it('refuses by name a move of a Pokémon the game holds on the bench', () => {
    const script = handCast(
      4,
      { user: { side: 'far', index: 1 } },
      ...BACK_AND_FORTH,
      '|move|p2a: Tyranitar|Rock Slide|p1a: Dugtrio',
    )
    expect(() => writeScript(script, NUMBERS)).toThrow(
      new Error(
        `${logLine(NEXT + 4)}: the log names Skarmory, which the game does not hold in place`,
      ),
    )
  })

  // Scene: Dugtrio's Heal Bell cures Skarmory on the bench, as `gen3randombattle-2717609379`
  // logs it (#139). Skarmory's mon ID names it, and nothing of the turn lists (#159).
  it('plays the cure of a Pokémon on the bench', () => {
    const lines = [
      ...BACK_AND_FORTH,
      '|move|p2a: Tyranitar|Heal Bell|p2a: Tyranitar',
      '|-activate|p2a: Tyranitar|move: Heal Bell',
      '|-curestatus|p2: Skarmory|tox|[silent]',
    ]
    const { commands, fallbacks } = written(...lines)
    expect(commands.at(-1)).toBe('SC_OP_CURE_CONDITION 11')
    expect(fallbacks).toEqual([])
  })

  // The script reads a fainted Pokémon sent in again as a new team member: a hand-cast line.
  it('refuses by name a Pokémon sent in again after it fainted', () => {
    const script = handCast(
      6,
      { who: { side: 'far', index: 1 } },
      '|switch|p2a: Skarmory|Skarmory, M|100/100',
      '|-damage|p2a: Skarmory|0 fnt',
      '|faint|p2a: Skarmory',
      '|switch|p2a: Tyranitar|Tyranitar, M|100/100',
      '|turn|2',
      '|switch|p2a: Gengar|Gengar, M|100/100',
    )
    expect(() => writeScript(script, NUMBERS)).toThrow(
      new Error(`${logLine(NEXT + 6)}: the log sends in Skarmory, which fainted`),
    )
  })
})

// Scene: a Substitute's start (lane plan D10). The game takes the HP first and the log after the
// start, so the start writes the drop and shows its line; the drop then writes nothing.
describe('a Substitute that plays', () => {
  it('shows its drop’s line in the start’s write, and the drop writes no command', () => {
    const { actions } = writeScript(
      scriptOf(
        '|turn|1',
        '|move|p1a: Dugtrio|Substitute|p1a: Dugtrio',
        '|-start|p1a: Dugtrio|Substitute',
        '|-damage|p1a: Dugtrio|75/100',
      ),
      NUMBERS,
    )
    const writes = actions.flat()
    const start = writes.find((write) => write.line === NEXT + 2)
    expect(start?.shows).toEqual([NEXT + 3])
    expect(start?.commands.map((one) => one.command)).toContain('SC_SUBSTITUTE_CREATE')
    expect(writes.find((write) => write.line === NEXT + 3)?.commands).toEqual([])
  })
})

// Scene: the turn's end (lane plan D9). ServerControl_TurnCheck hides the message window before
// the weather, so the line of the turn's last move goes before the first residual block.
describe('the residual lines of a turn', () => {
  it('open with SC_HIDE_MSG_WINDOW once per turn, in the first residual block', () => {
    const residual = (dugtrio: number, tyranitar: number) => [
      '|',
      `|-heal|p2a: Tyranitar|${String(tyranitar)}/100|[from] item: Leftovers`,
      `|-heal|p1a: Dugtrio|${String(dugtrio)}/100|[from] item: Leftovers`,
      '|upkeep',
    ]
    const { actions } = writeScript(
      scriptOf(
        '|turn|1',
        '|move|p2a: Tyranitar|Rock Slide|p1a: Dugtrio',
        '|-damage|p1a: Dugtrio|50/100',
        '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar',
        '|-damage|p2a: Tyranitar|60/100',
        ...residual(56, 66),
        '|turn|2',
        ...residual(62, 72),
        '|turn|3',
      ),
      NUMBERS,
    )
    const hide = { command: 'SC_HIDE_MSG_WINDOW', args: [NUMBERS.effects.hideWindow] }
    const opens = actions
      .flat()
      .filter((write) => write.commands.length > 0)
      .map((write) => [write.line - NEXT, write.commands[0]?.command === 'SC_HIDE_MSG_WINDOW'])
    expect(opens).toEqual([
      [1, false],
      [2, false],
      [3, false],
      [4, false],
      [6, true],
      [7, false],
      [11, true],
      [12, false],
    ])
    expect(actions.flat().find((write) => write.line === NEXT + 6)?.commands[0]).toEqual(hide)
  })
})
