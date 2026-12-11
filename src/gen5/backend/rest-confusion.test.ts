import { describe, expect, it } from 'vitest'

import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { cmd, constant, effectWrites, FAR, NEAR, numberOf, writtenAt } from './effect-testing.ts'
import { lineId } from './lines.ts'
import { gen5Item } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import { STATUS_SEQUENCES } from './status.ts'

// The status rows of the Gen 1 to 4 test replays (#162), in the invented battle of REPLAY_NUMBERS:
// Dugtrio, mon ID 40, at position 0 against Tyranitar, mon ID 10, at position 1.
const DUGTRIO = NEAR.firstMonId
const TYRANITAR = FAR.firstMonId
const { addEffects, conditionValues } = NUMBERS.effects
const NONE = numberOf(NUMBERS.pkm.items, 'ITEM_NONE')

const said = (line: keyof typeof GEN5_EFFECT_LINES, ...args: number[]): ServerCommand => ({
  command: GEN5_EFFECT_LINES[line].bank === 'set' ? 'SC_MSG_SET' : 'SC_MSG_STD',
  message: lineId(NUMBERS.text, GEN5_EFFECT_LINES[line]),
  args,
})
const writes = (...lines: string[]) => effectWrites(STATUS_SEQUENCES, ...lines)
const cured = (monId: number) => [
  cmd('SC_OP_CURE_CONDITION', monId),
  cmd('SC_SET_GAUGE_STATUS', monId, constant('CONDITION_NONE')),
]

// Scene: Jynx rests at low HP (smogtours-gen1ou-995161). HandlerRest puts it to sleep for Rest's own
// turns with one line, then heals it with no line.
describe("Rest's sleep", () => {
  const all = writes(
    '|-damage|p1a: Dugtrio|30/100',
    '|move|p1a: Dugtrio|Rest|p1a: Dugtrio',
    '|-status|p1a: Dugtrio|slp|[from] move: Rest',
    '|-heal|p1a: Dugtrio|100/100 slp|[silent]',
  )

  it("sets sleep with Rest's value, then the icon, the effect and Rest's line", () => {
    expect(writtenAt(all, 2)).toEqual([
      cmd('SC_OP_SET_CONDITION', DUGTRIO, constant('CONDITION_SLEEP'), conditionValues.rest),
      cmd('SC_SET_GAUGE_STATUS', DUGTRIO, constant('CONDITION_SLEEP')),
      cmd('SC_EFFECT_BY_POS', NEAR.pos, numberOf(addEffects, 'CONDITION_SLEEP')),
      said('restSlept', DUGTRIO),
    ])
  })

  it('heals with the effect, the HP and the gauge, and no line', () => {
    expect(writtenAt(all, 3)).toEqual([
      cmd('SC_EFFECT_BY_POS', NEAR.pos, NUMBERS.flow.recoverEffect),
      cmd('SC_OP_ADD_HP', DUGTRIO, 70),
      cmd('SC_UPDATE_HP_GAUGE', DUGTRIO),
    ])
  })

  it('has no sequence for a silent heal with no Rest before it', () => {
    const lines = ['|-damage|p1a: Dugtrio|30/100', '|-heal|p1a: Dugtrio|50/100|[silent]']
    expect(writtenAt(writes(...lines), 1)).toBeUndefined()
  })

  // Scene: the Pokémon holds a Lum Berry. Showdown lets it eat the berry inside Rest's status, so
  // the berry's two lines stand between the sleep and the heal (Gen 3 to 5).
  const eats = (status: string, who = 'p1a: Dugtrio') => [
    '|-damage|p1a: Dugtrio|30/100',
    `|-status|p1a: Dugtrio|slp${status}`,
    `|-enditem|${who}|Lum Berry|[eat]`,
    `|-curestatus|${who}|slp|[msg]`,
    '|-heal|p1a: Dugtrio|100/100|[silent]',
  ]

  it('heals past the two lines of a berry that the Pokémon ate', () => {
    const berry = writes(...eats('|[from] move: Rest'))
    expect(writtenAt(berry, 4)).toEqual(writtenAt(all, 3))
  })

  it('has no sequence for a silent heal after a berry that ended another sleep', () => {
    expect(writtenAt(writes(...eats('')), 4)).toBeUndefined()
  })

  it('has no sequence for a silent heal after a berry of another Pokémon', () => {
    const other = eats('|[from] move: Rest', 'p2a: Tyranitar')
    expect(writtenAt(writes(...other), 4)).toBeUndefined()
  })
})

// Scene: Misdreavus' Confuse Ray hits Skarmory, which hits itself the same turn (gen2ou-2718267553).
// ServerDisplay_AddCondition shows no icon for confusion.
describe('confusion', () => {
  const all = writes(
    '|move|p1a: Dugtrio|Confuse Ray|p2a: Tyranitar',
    '|-start|p2a: Tyranitar|confusion',
    '|-activate|p2a: Tyranitar|confusion',
    '|-damage|p2a: Tyranitar|93/100|[from] confusion',
  )
  const effect = cmd('SC_EFFECT_BY_POS', FAR.pos, numberOf(addEffects, 'CONDITION_CONFUSION'))

  it('starts with the condition, its effect and its line', () => {
    const condition = constant('CONDITION_CONFUSION')
    expect(writtenAt(all, 1)).toEqual([
      cmd('SC_OP_SET_CONDITION', TYRANITAR, condition, conditionValues.confusion),
      effect,
      said('becameConfused', TYRANITAR),
    ])
  })

  // Scene: Dugtrio's Outrage ends and it grows confused (#195, R38). HandlerThrashEnd adds the
  // condition with noMessage and a string of its own; BattleHandler_AddCondition still runs the
  // condition, its effect and the handler's line.
  it('starts from fatigue with the condition, its effect and the rampage line', () => {
    const tired = writes('|-start|p1a: Dugtrio|confusion|[fatigue]')
    expect(writtenAt(tired, 0)).toEqual([
      cmd(
        'SC_OP_SET_CONDITION',
        DUGTRIO,
        constant('CONDITION_CONFUSION'),
        conditionValues.confusion,
      ),
      cmd('SC_EFFECT_BY_POS', NEAR.pos, numberOf(addEffects, 'CONDITION_CONFUSION')),
      said('fatigueConfused', DUGTRIO),
    ])
  })

  it('shows its effect and its line before the move', () => {
    expect(writtenAt(all, 2)).toEqual([effect, said('confused', TYRANITAR)])
  })

  it('hits with its own command, then the HP, the gauge and the line', () => {
    expect(writtenAt(all, 3)).toEqual([
      cmd('SC_CONFUSION_DAMAGE', TYRANITAR),
      cmd('SC_OP_SUBTRACT_HP', TYRANITAR, 7),
      cmd('SC_UPDATE_HP_GAUGE', TYRANITAR),
      said('hurtItself', TYRANITAR),
    ])
  })

  it('has no sequence for another condition', () => {
    const lines = ['|-start|p1a: Dugtrio|Attract', '|-activate|p1a: Dugtrio|Attract']
    const all = writes(...lines, '|-damage|p1a: Dugtrio|90/100|[from] Leech Seed')
    expect([0, 1, 2].map((at) => writtenAt(all, at))).toEqual([undefined, undefined, undefined])
  })
})

// Scene: Jumbo Shrimp eats its Lum Berry as it is poisoned (gen3ou-2717564545). CommonUseForStatus
// cures through BattleHandler_CureCondition, whose line names the berry; then the berry is gone.
describe('a cure by a Lum Berry', () => {
  const lum = gen5Item('Lum Berry')

  it.each([
    ['tox', 'itemCuredPoison'],
    ['psn', 'itemCuredPoison'],
    ['brn', 'itemCuredBurn'],
    ['par', 'itemCuredParalysis'],
    ['slp', 'itemWokeUp'],
    ['frz', 'itemThawed'],
  ] as const)('cures %s, names the berry and uses it up', (status, line) => {
    const all = writes(
      `|-status|p2a: Tyranitar|${status}`,
      '|-enditem|p2a: Tyranitar|Lum Berry|[eat]',
      `|-curestatus|p2a: Tyranitar|${status}|[msg]`,
    )
    expect(writtenAt(all, 2)).toEqual([
      ...cured(TYRANITAR),
      said(line, TYRANITAR, lum),
      cmd('SC_OP_SET_ITEM', TYRANITAR, NONE),
      cmd('SC_OP_CONSUME_ITEM', TYRANITAR, lum),
    ])
  })

  it('keeps the plain line where another Pokémon ate the berry', () => {
    const all = writes(
      '|-enditem|p1a: Dugtrio|Lum Berry|[eat]',
      '|-curestatus|p2a: Tyranitar|par|[msg]',
    )
    expect(writtenAt(all, 1)).toEqual([...cured(TYRANITAR), said('statusCured', TYRANITAR)])
  })
})

// Scene: Blissey's Aromatherapy cures its team in one line of an older log (smogtours-gen3ou-994052).
// The game cures each Pokémon with a status, in the party's order, with the line of its status.
describe("a team's cure in one line", () => {
  const POISONED = [
    '|-status|p2a: Tyranitar|tox',
    '|switch|p2a: Skarmory|Skarmory, M|100/100',
    '|-status|p2a: Skarmory|par',
  ]
  const [BENCHED, SKARMORY] = [TYRANITAR, TYRANITAR + 1]
  const cureTeam = (cause: string) => `|-cureteam|p2a: Skarmory${cause}`

  it("says the move's line, then cures the one in place and the one on the bench", () => {
    const all = writes(...POISONED, cureTeam('|[from] move: Aromatherapy'))
    expect(writtenAt(all, 3)).toEqual([
      said('soothingAroma'),
      ...cured(SKARMORY),
      said('paralysisCured', SKARMORY),
      cmd('SC_OP_CURE_CONDITION', BENCHED),
      said('poisonCured', BENCHED),
    ])
  })

  it('cures no status twice, and none of a fainted Pokémon', () => {
    const cure = cureTeam('|[from] move: Heal Bell')
    const twice = writes(...POISONED, cure, cure)
    expect(writtenAt(twice, 4)).toEqual([said('bellChimed')])
    const after = writes(
      '|-status|p2a: Tyranitar|tox',
      '|faint|p2a: Tyranitar',
      '|switch|p2a: Skarmory|Skarmory, M|100/100',
      cure,
    )
    expect(writtenAt(after, 3)).toEqual([said('bellChimed')])
  })

  it('has no sequence with no move of a team’s cure', () => {
    expect(writtenAt(writes(...POISONED, cureTeam('')), 3)).toBeUndefined()
  })
})
