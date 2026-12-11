import { describe, expect, it } from 'vitest'

import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import {
  cmd,
  known,
  NEAR,
  said,
  sendIn,
  SKARMORY_IN,
  SWITCH_OUT,
  writtenAt,
} from './switch-testing.ts'

// The invented battle of switch-testing.ts: Dugtrio, mon ID 40, leads for Alice at position 0,
// and Skarmory, 41, comes in for it.
const { selfSwitchEffects, batonPassFlag } = NUMBERS.flow

/** ServerControl_SwitchOutCore with ServerControl_SwitchOut's effect, with no recall line. */
const switchOut = [cmd('SC_RECALL', NEAR.pos, SWITCH_OUT), cmd('SC_OP_CLEAR_FOR_SWITCH', 40)]

// Scene: Dugtrio's U-turn hits Tyranitar, and Dugtrio goes back to Alice. HandlerUturn pushes
// BattleHandler_Switch with its went-back line and the switch-out, then BattleHandler_EffectAtPos
// with the move's own effect at Dugtrio's place; ServerControl_MidTurnSwitchIn sends Skarmory in.
describe('a switch that U-turn or Volt Switch makes', () => {
  it.each([
    ['U-turn', known(selfSwitchEffects.MOVE_U_TURN, 'MOVE_U_TURN')],
    ['Volt Switch', known(selfSwitchEffects.MOVE_VOLT_SWITCH, 'MOVE_VOLT_SWITCH')],
  ])(
    '%s’s switch-in sends the went-back line, the recall, the clear and the move’s effect, then the send-in with its line',
    (move, effect) => {
      const lines = [
        `|move|p1a: Dugtrio|${move}|p2a: Tyranitar`,
        '|-damage|p2a: Tyranitar|80/100',
        `${SKARMORY_IN}|[from] ${move}`,
      ]
      expect(writtenAt(3, ...lines)).toEqual({
        commands: [
          said('wentBack', 40, NEAR.client),
          ...switchOut,
          cmd('SC_EFFECT_BY_POS', NEAR.pos, effect),
          ...sendIn(NEAR, 1, 1),
        ],
        fallbacks: [],
      })
    },
  )
})

// Scene: Dugtrio's U-turn hits Tyranitar, and Tyranitar's Pursuit catches Dugtrio as it leaves. The
// went-back line is HandlerUturn's BattleHandler_Switch line, which ServerControl_SwitchOut puts
// before it runs the Pursuit: the log's activation (line 3) writes it, and the switch writes
// none (#195).
describe("a U-turn under a foe's Pursuit", () => {
  const OPEN = [
    '|move|p1a: Dugtrio|U-turn|p2a: Tyranitar',
    '|-damage|p2a: Tyranitar|80/100',
    '|-activate|p1a: Dugtrio|move: Pursuit',
    '|move|p2a: Tyranitar|Pursuit|p1a: Dugtrio|[from] Pursuit',
  ]
  const BACK = said('wentBack', 40, NEAR.client)

  it('says the went-back line at the activation and leaves it out of the switch', () => {
    const lines = [...OPEN, '|-damage|p1a: Dugtrio|60/100', `${SKARMORY_IN}|[from] U-turn`]
    expect(writtenAt(3, ...lines).commands).toEqual([BACK])
    expect(writtenAt(6, ...lines)).toEqual({
      commands: [
        ...switchOut,
        cmd('SC_EFFECT_BY_POS', NEAR.pos, known(selfSwitchEffects.MOVE_U_TURN, 'MOVE_U_TURN')),
        ...sendIn(NEAR, 1, 1),
      ],
      fallbacks: [],
    })
  })

  it('does the same for Volt Switch', () => {
    const lines = [
      ...OPEN.map((line) => line.replace('U-turn', 'Volt Switch')),
      '|-damage|p1a: Dugtrio|60/100',
      `${SKARMORY_IN}|[from] Volt Switch`,
    ]
    expect(writtenAt(3, ...lines).commands).toEqual([BACK])
    expect(writtenAt(6, ...lines).commands).toEqual([
      ...switchOut,
      cmd(
        'SC_EFFECT_BY_POS',
        NEAR.pos,
        known(selfSwitchEffects.MOVE_VOLT_SWITCH, 'MOVE_VOLT_SWITCH'),
      ),
      ...sendIn(NEAR, 1, 1),
    ])
  })

  it('says the line at the activation for a Pokémon that the Pursuit faints, with no recall', () => {
    const lines = [...OPEN, '|-damage|p1a: Dugtrio|0 fnt', '|faint|p1a: Dugtrio']
    const written = writtenAt(3, ...lines)
    expect(written.commands).toEqual([BACK])
    expect(writtenAt(7, ...lines).commands.map((one) => one.command)).not.toContain('SC_RECALL')
  })
})

// Scene: Dugtrio passes to Skarmory. HandlerBatonPass sets the Baton Pass flag on Dugtrio
// (scPut_SetContFlag) and pushes BattleHandler_Switch with no line; as Skarmory comes in,
// HandlerPosBatonPass's BattleHandler_BatonPass copies Dugtrio's stages and conditions to it.
describe('a switch by Baton Pass', () => {
  const PASS = ['|move|p1a: Dugtrio|Baton Pass|p1a: Dugtrio', `${SKARMORY_IN}|[from] Baton Pass`]
  const passed = [
    cmd('SC_OP_SET_CONDITION_FLAG', 40, batonPassFlag),
    ...switchOut,
    ...sendIn(NEAR, 1, 2),
    cmd('SC_OP_BATON_PASS', 40, 41),
  ]
  const SUBSTITUTE = [
    '|move|p1a: Dugtrio|Substitute|p1a: Dugtrio',
    '|-start|p1a: Dugtrio|Substitute',
    '|-damage|p1a: Dugtrio|75/100',
    '|turn|2',
  ]

  it('sends the flag, the recall with no line, the send-in and the Baton Pass op', () => {
    expect(writtenAt(3, '|turn|2', ...PASS)).toEqual({ commands: passed, fallbacks: [] })
  })

  it('puts the doll at the new Pokémon when a Substitute passes', () => {
    expect(writtenAt(6, ...SUBSTITUTE, ...PASS).commands).toEqual([
      ...passed,
      cmd('SC_SUBSTITUTE_CREATE', NEAR.pos),
    ])
  })

  it('puts no doll when the Substitute broke before the pass', () => {
    const broken = [
      '|move|p2a: Tyranitar|Crunch|p1a: Dugtrio',
      '|-end|p1a: Dugtrio|Substitute',
      '|turn|3',
    ]
    const commands = writtenAt(9, ...SUBSTITUTE, ...broken, ...PASS).commands
    expect(commands.map((one) => one.command)).not.toContain('SC_SUBSTITUTE_CREATE')
    expect(commands.at(-1)).toEqual(cmd('SC_OP_BATON_PASS', 40, 41))
  })
})
