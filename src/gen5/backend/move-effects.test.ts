import { describe, expect, it } from 'vitest'

import { DOUBLES_NEXT, doublesScriptOf } from '../../script/testing.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_DOUBLES_LINES } from './doubles-lines.ts'
import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { cmd, effectWrites, FAR, NEAR, SWAPPED_DOUBLE, writtenAt } from './effect-testing.ts'
import { lineId } from './lines.ts'
import { MOVE_EFFECT_SEQUENCES } from './move-effects.ts'
import { writeScript } from './moves.ts'
import { gen5Move } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import { buildGen5Replay } from './replay.ts'

// The invented battle of REPLAY_NUMBERS: Dugtrio, mon ID 40 at position 0, against Tyranitar, mon
// ID 10 at position 1. Line 0 is the first line after `|turn|1`. The scenes take their lines
// from the two Gen 5 OU test replays.
const DUGTRIO = NEAR.firstMonId
const TYRANITAR = FAR.firstMonId

const set = (line: keyof typeof GEN5_EFFECT_LINES, ...args: number[]): ServerCommand => ({
  command: 'SC_MSG_SET',
  message: lineId(NUMBERS.text, GEN5_EFFECT_LINES[line]),
  args,
})
const writes = (...lines: string[]) => effectWrites(MOVE_EFFECT_SEQUENCES, ...lines)

// Scene: Politoed protects itself, and Darmanitan's U-turn meets the protection
// (gen5ou-2718717830, turn 1). HandlerProtect sets its turn flag and its counter, which the
// client's view never reads, and puts its line; ServerControl_RemoveNoEffectTargets puts the
// block's line.
describe('Protect', () => {
  const all = writes(
    '|move|p1a: Dugtrio|Protect|p1a: Dugtrio',
    '|-singleturn|p1a: Dugtrio|Protect',
    '|move|p2a: Tyranitar|U-turn|p1a: Dugtrio',
    '|-activate|p1a: Dugtrio|move: Protect',
  )

  it('shows its line', () => {
    expect(writtenAt(all, 1)).toEqual([set('protected', DUGTRIO)])
  })

  it("shows the block's line for the Pokémon it protects", () => {
    expect(writtenAt(all, 3)).toEqual([set('protectBlocked', DUGTRIO)])
  })
})

// Scene: Breloom tightens its focus before the turn's moves (smogtours-gen5ou-862240, turn 4).
// HandlerFocuspunch sets a turn flag, then BattleHandler_EffectAtPos hides the message window and
// plays the effect at the user's position, and the handler's line follows.
describe('Focus Punch', () => {
  it('hides the window, plays the focus effect at the user and shows the line', () => {
    const all = writes('|-singleturn|p1a: Dugtrio|move: Focus Punch')
    expect(writtenAt(all, 0)).toEqual([
      cmd('SC_HIDE_MSG_WINDOW', NUMBERS.effects.hideWindow),
      cmd('SC_EFFECT_BY_POS', NEAR.pos, NUMBERS.effects.focusEffect),
      set('focusing', DUGTRIO),
    ])
  })
})

// Scene: Conkeldurr's Drain Punch hits Landorus and drains its HP (smogtours-gen5ou-862240, turn
// 8). ServerControl_DamageDrain heals through ServerControl_RecoverHPCore and names the Pokémon
// drained.
describe('a drain', () => {
  it('heals with the effect, the HP and the gauge, then names the Pokémon drained', () => {
    const all = writes(
      '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|76/100',
      '|move|p2a: Tyranitar|Drain Punch|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|74/100',
      '|-heal|p2a: Tyranitar|88/100|[from] drain|[of] p1a: Dugtrio',
    )
    expect(writtenAt(all, 4)).toEqual([
      cmd('SC_EFFECT_BY_POS', FAR.pos, NUMBERS.flow.recoverEffect),
      cmd('SC_OP_ADD_HP', TYRANITAR, 12),
      cmd('SC_UPDATE_HP_GAUGE', TYRANITAR),
      set('drained', DUGTRIO),
    ])
  })

  // The cause reads as @pkmn's Gen 5 condition `drain`, whatever the letter case of the log.
  it('heals the same way for a cause spelt `[from] Drain`', () => {
    const lines = (cause: string) =>
      writes(
        '|move|p2a: Tyranitar|Drain Punch|p1a: Dugtrio',
        '|-damage|p1a: Dugtrio|74/100',
        `|-heal|p2a: Tyranitar|88/100|[from] ${cause}|[of] p1a: Dugtrio`,
      )
    expect(writtenAt(lines('Drain'), 2)).toEqual(writtenAt(lines('drain'), 2))
    expect(writtenAt(lines('Drain'), 2)).toContainEqual(set('drained', DUGTRIO))
  })
})

// Scene: Skarmory's Brave Bird hits, and the recoil costs Skarmory HP (census replay
// gen5ou-2720451296, turn 5). ServerControl_CalcRecoil sets its line for the move's user and
// takes the HP through ServerControl_SimpleDamageCore, which shows the line after the bar.
describe('recoil', () => {
  const all = writes(
    '|move|p1a: Dugtrio|Brave Bird|p2a: Tyranitar',
    '|-damage|p2a: Tyranitar|59/100',
    '|-damage|p1a: Dugtrio|77/100|[from] Recoil',
    '|move|p2a: Tyranitar|Crunch|p1a: Dugtrio',
    '|-damage|p1a: Dugtrio|60/100',
    '|-damage|p1a: Dugtrio|50/100|[from] Recoil',
  )

  it("takes the user's HP with its gauge, then shows the recoil line with the user", () => {
    expect(writtenAt(all, 2)).toEqual([
      cmd('SC_OP_SUBTRACT_HP', DUGTRIO, 23),
      cmd('SC_UPDATE_HP_GAUGE', DUGTRIO),
      set('recoil', DUGTRIO),
    ])
  })

  it("writes nothing for a recoil on another Pokémon than the move's user", () => {
    expect(writtenAt(all, 5)).toBeUndefined()
  })
})

// Scene: Starmie at 40/100 uses Recover (census replay gen5ou-2720893786); Blissey's Soft-Boiled
// and Ferrothorn's Synthesis in sun heal the same way. ServerControl_SimpleRecover heals each
// target through ServerControl_RecoverHP and ServerControl_RecoverHPCore (the heal's effect at
// its position, the HP and the gauge), then puts its line with the target.
describe("a status move's heal of its user", () => {
  it.each(['Recover', 'Soft-Boiled', 'Synthesis'])(
    'heals with the effect, the HP and the gauge after %s, then shows its line',
    (move) => {
      const all = writes(
        '|move|p2a: Tyranitar|Earthquake|p1a: Dugtrio',
        '|-damage|p1a: Dugtrio|40/100',
        `|move|p1a: Dugtrio|${move}|p1a: Dugtrio`,
        '|-heal|p1a: Dugtrio|90/100',
      )
      expect(writtenAt(all, 3)).toEqual([
        cmd('SC_EFFECT_BY_POS', NEAR.pos, NUMBERS.flow.recoverEffect),
        cmd('SC_OP_ADD_HP', DUGTRIO, 50),
        cmd('SC_UPDATE_HP_GAUGE', DUGTRIO),
        set('hpRestored', DUGTRIO),
      ])
    },
  )

  // Rest puts its sleep and a heal with no line of ServerControl_SimpleRecover; Wish's heal comes
  // a turn later by its own effect; Copycat's Recover waits whole as a called move (moves.ts).
  it.each([
    [
      'Rest',
      [
        '|move|p1a: Dugtrio|Rest|p1a: Dugtrio',
        '|-status|p1a: Dugtrio|slp|[from] move: Rest',
        '|-heal|p1a: Dugtrio|100/100 slp|[silent]',
      ],
    ],
    [
      'Wish',
      [
        '|move|p1a: Dugtrio|Wish|p1a: Dugtrio',
        '|-heal|p1a: Dugtrio|100/100|[from] move: Wish|[wisher] Dugtrio',
      ],
    ],
    [
      'Recover called by Copycat',
      [
        '|move|p1a: Dugtrio|Recover|p1a: Dugtrio|[from] move: Copycat',
        '|-heal|p1a: Dugtrio|100/100',
      ],
    ],
    [
      'Heal Pulse on its target',
      ['|move|p2a: Tyranitar|Heal Pulse|p1a: Dugtrio', '|-heal|p1a: Dugtrio|100/100'],
    ],
    [
      'a damaging move',
      [
        '|move|p1a: Dugtrio|Giga Drain|p2a: Tyranitar',
        '|-damage|p2a: Tyranitar|80/100',
        '|-heal|p1a: Dugtrio|100/100',
      ],
    ],
  ])('writes nothing for the heal after %s', (_, lines) => {
    const all = writes(
      '|move|p2a: Tyranitar|Earthquake|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|40/100',
      ...lines,
    )
    expect(writtenAt(all, lines.length + 1)).toBeUndefined()
  })
})

// Scene: Latios switches out, and Scizor's Pursuit hits it first (census replay
// smogtours-gen5ou-996448, turn 3). ServerControl_ChangePokemon puts the recall line
// (ServerDisplay_RecallMessage) before ServerControl_SwitchOut runs the Pursuit.
describe('Pursuit on a switch', () => {
  it('writes the recall line of the Pokémon that leaves for the activation', () => {
    const all = writes(
      '|-activate|p2a: Tyranitar|move: Pursuit',
      '|move|p1a: Dugtrio|Pursuit|p2a: Tyranitar|[from] Pursuit',
      '|-damage|p2a: Tyranitar|60/100',
    )
    expect(writtenAt(all, 0)).toEqual([cmd('SC_RECALL_MSG', FAR.client, FAR.firstMonId)])
  })

  // Scene: in a double the recall line names the client of the double's setup. With the clients
  // the other way round, Bob's Tyranitar is client 3's first Pokémon, mon ID 40.
  it("names the client of the double's setup in a double", () => {
    const script = doublesScriptOf(
      '|turn|1',
      '|-activate|p2a: Tyranitar|move: Pursuit',
      '|move|p1a: Dugtrio|Pursuit|p2a: Tyranitar|[from] Pursuit',
      '|-damage|p2a: Tyranitar|60/100',
    )
    const written = writeScript(script, SWAPPED_DOUBLE).actions.flat()
    const far = SWAPPED_DOUBLE.battle.double.clients.opponent
    expect(far).not.toBe(FAR.client)
    expect(written.find((one) => one.line === DOUBLES_NEXT + 1)?.commands).toEqual([
      cmd('SC_RECALL_MSG', far, NEAR.firstMonId),
    ])
  })
})

// Scene: Politoed's Helping Hand readies its ally Kingdra (gen5vgc2013-2715845058, log lines
// 96-97), here Tyranitar's for Zapdos in the invented double (positions 0 and 3, mon IDs 10 and
// 11). The move animates from the user's position to the ally's, and HandlerHelpingHandReady puts
// a message that names both.
describe('Helping Hand', () => {
  const written = writeScript(
    doublesScriptOf(
      '|turn|1',
      '|move|p2a: Tyranitar|Helping Hand|p2b: Zapdos',
      '|-singleturn|p2b: Zapdos|Helping Hand|[of] p2a: Tyranitar',
    ),
    NUMBERS,
  ).actions.flat()
  const commandsAt = (line: number) =>
    written.find((one) => one.line === DOUBLES_NEXT + line)?.commands

  it("animates at the ally's position", () => {
    expect(commandsAt(1)).toEqual([
      cmd('SC_MOVE_MSG', 10, gen5Move('Helping Hand')),
      cmd('SC_MOVE_ANIM', 0, 3, gen5Move('Helping Hand'), 0),
    ])
  })

  // Scene: a log whose Helping Hand names no user (`[of]`) leaves the game's line without its
  // first Pokémon: the event goes on the unplayed list.
  it('lists a Helping Hand without its user as unplayed', () => {
    const script = doublesScriptOf(
      '|turn|1',
      '|move|p2a: Tyranitar|Helping Hand|p2b: Zapdos',
      '|-singleturn|p2b: Zapdos|Helping Hand',
    )
    const { fallbacks } = buildGen5Replay(script, NUMBERS, 'gen5doublesou-1')
    expect(
      fallbacks.flatMap((one) =>
        one.kind === 'unplayed'
          ? [`${one.event} ${String(one.line - DOUBLES_NEXT)} ${one.cause}`]
          : [],
      ),
    ).toEqual(['singleTurn 2 no sequence'])
  })

  it('names the user and the ally in its line', () => {
    const readyHelp = GEN5_DOUBLES_LINES.readyHelp
    expect(commandsAt(2)).toEqual([
      { command: 'SC_MSG_SET', message: lineId(NUMBERS.text, readyHelp), args: [10, 11] },
    ])
  })
})

// Scene: an effect of a move that this module has no sequence for writes nothing.
describe('the move effects it leaves', () => {
  it('writes nothing for Magic Coat, another block, another heal, a drain with no source or Trick', () => {
    const all = writes(
      '|-singleturn|p1a: Dugtrio|move: Magic Coat',
      '|-block|p1a: Dugtrio|move: Quick Guard',
      '|-heal|p1a: Dugtrio|100/100|[from] item: Leftovers',
      '|-heal|p1a: Dugtrio|100/100|[from] drain',
      '|-activate|p1a: Dugtrio|move: Trick|[of] p2a: Tyranitar',
    )
    expect([0, 1, 2, 3, 4].map((at) => writtenAt(all, at))).toEqual(Array(5).fill(undefined))
  })
})
