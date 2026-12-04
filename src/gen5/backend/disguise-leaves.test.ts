import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build.ts'
import { writeScript } from './moves.ts'
import { gen5Move } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import { NO_LINE } from './switch-out.ts'
import { cmd, DRAG, known, NEAR, recall, said, sendIn } from './switch-testing.ts'

// Alice's Zoroark leads as Terrakion, so the game holds Terrakion, mon ID 40, in place. It leaves
// alive, and the log sends in the real Terrakion next (#159).
const introOf = (team: readonly string[]) => [
  '|gen|5',
  '|player|p1|Alice|1|',
  '|player|p2|Bob|2|',
  `|teamsize|p1|${String(team.length)}`,
  '|teamsize|p2|1',
  ...team.map((one) => `|poke|p1|${one}|item`),
  '|poke|p2|Tyranitar, M|item',
  '|teampreview',
  '|start',
  '|switch|p1a: Terrakion|Terrakion|100/100',
  '|switch|p2a: Tyranitar|Tyranitar, M|100/100',
  '|turn|1',
]
const REVEALED = [
  '|move|p2a: Tyranitar|Crunch|p1a: Terrakion',
  '|-damage|p1a: Terrakion|40/100',
  '|replace|p1a: Zoroark|Zoroark, M',
  '|-end|p1a: Zoroark|Illusion',
  '|turn|2',
]
const TERRAKION = '|switch|p1a: Terrakion|Terrakion|100/100'
const SKARMORY = '|switch|p1a: Skarmory|Skarmory, M|100/100'

/** The commands of the last `count` of `lines`, which follow `|turn|1`, with Alice's `team`. */
function endWith(count: number, team: readonly string[], ...lines: string[]) {
  const log = [...introOf(team), ...lines]
  const script = buildBattleScript(`${log.join('\n')}\n`)
  const written = writeScript(script, NUMBERS).actions.flat()
  return written.flatMap(({ line, commands }) => (line >= log.length - count ? commands : []))
}

const lastWith = (team: readonly string[], ...lines: string[]) => endWith(1, team, ...lines)

const TEAM = ['Terrakion', 'Skarmory, M', 'Zoroark, M']
const lastOf = (...lines: string[]) => lastWith(TEAM, ...lines)

const burn = (monId: number) => {
  const { constants } = NUMBERS.battle
  const { permanent } = NUMBERS.effects.conditionValues
  const burned = known(constants.CONDITION_BURN, 'CONDITION_BURN')
  return cmd('SC_OP_SET_CONDITION', monId, burned, permanent)
}
const cure = (monId: number) => cmd('SC_OP_CURE_CONDITION', monId)

describe('a disguised Pokémon that leaves alive for the one it posed as', () => {
  // The game recalls Terrakion and sends it in again: the clear takes the stages, and the HP
  // follows the log's.
  it('plays the recall and the send-in of the Pokémon in place, once revealed', () => {
    expect(lastOf(...REVEALED, TERRAKION)).toEqual([
      ...recall(NEAR, 40),
      cmd('SC_OP_ADD_HP', 40, 60),
      ...sendIn(NEAR, 0, 2),
    ])
  })

  it('plays them where the log never ends the disguise', () => {
    expect(lastOf('|-damage|p1a: Terrakion|70/100', TERRAKION)).toEqual([
      ...recall(NEAR, 40),
      cmd('SC_OP_ADD_HP', 40, 30),
      ...sendIn(NEAR, 0, 1),
    ])
  })

  it('plays them where the log never shows who posed, with no status left', () => {
    const lines = ['|-status|p1a: Terrakion|brn', TERRAKION]
    expect(lastWith(['Terrakion', 'Skarmory, M'], ...lines)).toEqual([
      ...recall(NEAR, 40),
      cure(40),
      ...sendIn(NEAR, 0, 1),
    ])
  })

  it('plays a drag to the Pokémon it posed as', () => {
    const roar = '|move|p2a: Tyranitar|Roar|p1a: Zoroark'
    const dragged = '|drag|p1a: Terrakion|Terrakion|40/100'
    expect(lastOf(...REVEALED, roar, dragged)).toEqual([
      cmd('SC_RECALL', NEAR.pos, DRAG),
      cmd('SC_OP_CLEAR_FOR_SWITCH', 40),
      ...sendIn(NEAR, 0, 2, NO_LINE),
      said('draggedOut', 40),
    ])
  })
})

// Stealth Rock takes Zoroark, as Terrakion again, when it comes in. Tyranitar moves after that, and
// the log names Zoroark as its target, where the game holds the fainted Terrakion in place.
describe('a move at a disguised Pokémon that fainted as it came in', () => {
  const FAINTED = [
    ...REVEALED,
    SKARMORY,
    '|turn|3',
    '|switch|p1a: Terrakion|Terrakion|10/100',
    '|-damage|p1a: Terrakion|0 fnt|[from] Stealth Rock',
    '|faint|p1a: Terrakion',
  ]
  const line = (move: string) => cmd('SC_MOVE_MSG', 10, gen5Move(move))

  it('plays its line and the failure where the move finds no target', () => {
    const crunch = '|move|p2a: Tyranitar|Crunch|p1: Zoroark|[notarget]'
    const commands = endWith(2, TEAM, ...FAINTED, crunch, '|-fail|p2a: Tyranitar')
    expect(commands).toEqual([line('Crunch'), { ...said('failed'), command: 'SC_MSG_STD' }])
  })

  it('plays a move at the side, with its look at the place', () => {
    expect(lastOf(...FAINTED, '|move|p2a: Tyranitar|Stealth Rock|p1: Zoroark')).toEqual([
      line('Stealth Rock'),
      cmd('SC_MOVE_ANIM', 1, NEAR.pos, gen5Move('Stealth Rock'), 0),
    ])
  })
})

// The game burns the Pokémon it holds in place, and a status stays through a switch.
describe('the status of a disguised Pokémon', () => {
  const BURNED = [...REVEALED, '|-status|p1a: Zoroark|brn']

  it('leaves the game’s Pokémon as the real one comes in', () => {
    const commands = lastOf(...BURNED, TERRAKION)
    expect(commands.slice(3, 5)).toEqual([cmd('SC_OP_ADD_HP', 40, 60), cure(40)])
  })

  it('leaves it as the real one comes in from the bench', () => {
    expect(lastOf(...BURNED, SKARMORY, '|turn|3', TERRAKION)).toContainEqual(cure(40))
  })

  it('follows the Pokémon that has it as that comes in under its own name', () => {
    const zoroark = '|switch|p1a: Zoroark|Zoroark, M|40/100 brn'
    const commands = lastOf(...BURNED, TERRAKION, '|turn|3', zoroark)
    expect(commands).toContainEqual(burn(41))
  })

  it('is gone with a faint, as the game clears it there', () => {
    const faint = ['|-damage|p1a: Zoroark|0 fnt', '|faint|p1a: Zoroark', '|', '|upkeep']
    expect(lastOf(...BURNED, ...faint, TERRAKION)).not.toContainEqual(cure(40))
  })
})
