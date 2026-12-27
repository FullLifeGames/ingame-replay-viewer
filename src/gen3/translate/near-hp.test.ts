import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build'
import { HP_SCALE } from '../../script/hp-scale'
import { scriptOf } from '../../script/testing'
import { apply } from '../jump/state'
import { freshState } from '../jump/battle-state'
import { Gen9Game, setOf } from '../live-sim-testing'
import { translate } from './index'
import { CRADILY, DYNAMAX, HEAD, hp, maxHp, SINGLE } from './max-hp-testing'

const LOG = [
  '|-damage|p1a: Dugtrio|150/300',
  '|-damage|p2a: Tyranitar|150/300',
  '|switch|p1a: Skarmory|Skarmory, M|100/200',
  '|switch|p2a: Heracross|Heracross, M|100/100',
]

/** The HP an instruction carries: a bar, a send-out or a switch-in. */
const hpsOf = ({ instructions }: ReturnType<typeof translate>) =>
  instructions
    .map(({ instruction }) => instruction)
    .flatMap((instruction) =>
      'hp' in instruction
        ? [`${instruction.op} ${instruction.side} ${String(instruction.hp)}`]
        : [],
    )

// Scene (live play, #192): the player's own Pokémon play on their real maximum HP, the foe's on the
// scale of 100, as in Black 2 (#177). The max HP of the near side comes by team index.
describe('the near side’s real maximum HP', () => {
  it('writes the near side’s HP on its real scale, the foe’s on 100', () => {
    const log = [
      CRADILY,
      '|switch|p2a: Appletun|Appletun, L86, F|100/100',
      '|-damage|p1a: Cradily|150/291',
      '|-damage|p2a: Appletun|50/100',
      '|switch|p1a: Skarmory|Skarmory, M|100/200',
    ]
    const script = buildBattleScript(['|gen|9', ...HEAD, '|start', ...log, ''].join('\n'))
    expect(hpsOf(translate(script, { nearMaxHp: [291, 200] }))).toEqual([
      'sendOut far 100',
      'sendOut near 291',
      'hp near 150',
      'hp far 50',
      'switchIn near 100',
    ])
  })

  // Without a live battle's maxima the same log is a replay with real HP (#218, max-hp.test.ts).
  it('plays a replay on the log’s own maxima when none is given', () => {
    expect(hpsOf(translate(scriptOf(...LOG)))).toEqual([
      'sendOut far 100',
      'sendOut near 100',
      'maxHp near 300',
      'hp near 150',
      'maxHp far 300',
      'hp far 150',
      'switchIn near 100',
      'switchIn far 100',
    ])
  })
})

/** The live translation's ops for a log of generation `gen`, on the maxima of its first request. */
const liveOps = (gen: number, near: number, ...lines: readonly string[]) => {
  const log = [`|gen|${String(gen)}`, ...HEAD, ...lines, ''].join('\n')
  const translation = translate(buildBattleScript(log), { nearMaxHp: [near], live: true })
  return { ...translation, ops: translation.instructions.map(({ instruction }) => instruction) }
}

// Scene (#258): the log changes a Pokémon's maximum HP, and the game's number has to follow it.
describe('a near maximum HP that changes in live play', () => {
  it('goes out ahead of the change that brings it, and only for the near side', () => {
    const foe = DYNAMAX.map((line) => line.replace('p1a: Cradily', 'p2a: Appletun'))
    const { ops } = liveOps(8, 291, ...SINGLE, ...DYNAMAX, ...foe, '|-damage|p1a: Cradily|291/582')

    expect(ops.filter(({ op }) => op === 'maxHp')).toEqual([maxHp('near', 0, 582, 582)])
    expect(ops.at(-1)).toEqual(hp('near', 291))
  })

  it('starts on the request’s maximum, whatever the log shows first', () => {
    const { parties, ops } = liveOps(9, 320, ...SINGLE)

    expect([parties.near[0]?.maxHp, parties.far[0]?.maxHp]).toEqual([320, 100])
    expect(ops).toContainEqual(maxHp('near', 0, 291, 291))
  })

  // Scene: Terapagos Terastallizes to its Stellar Form, which has more HP, and takes hits.
  it('equals the request after Terapagos turned Stellar', () => {
    const terapagos = { ...setOf('Terapagos', ['Splash']), ability: 'Tera Shift' }
    const team = [{ ...terapagos, teraType: 'Stellar' }, setOf('Blissey', ['Splash'])]
    const game = new Gen9Game({ p1: team, p2: [setOf('Snorlax', ['Tackle'])] })
    game.choose('team 12', 'team 1')
    const asked = () => {
      const condition = game.live.p1.request?.side?.pokemon[0]?.condition ?? ''
      return condition.split('/').map(Number)
    }
    const [, first = 0] = asked()
    game.choose('move 1 terastallize', 'move 1')
    game.choose('move 1', 'move 1')

    const [left, max = 0] = asked()
    const nearMaxHp = [first, HP_SCALE]
    const { parties, instructions } = translate(buildBattleScript(game.live.p1.log, 'p1'), {
      nearMaxHp,
      live: true,
    })
    const state = freshState(parties)
    for (const { instruction } of instructions) apply(state, instruction)

    expect(max).toBeGreaterThan(first)
    expect(state.parties.near[0]).toMatchObject({ hp: left, maxHp: max })
  })
})
