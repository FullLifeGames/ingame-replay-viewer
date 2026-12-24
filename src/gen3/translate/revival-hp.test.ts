// Revival Blessing's Pokémon gets its HP back in the game's own party (#231): MAX_HP for its slot
// at the HP the log gives, then the line. The game's list and a second revival both read the slot.
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build'
import { startOrder } from '../live-pick'
import { Gen9Game, setOf } from '../live-sim-testing'
import { translate } from './index'
import { battle, CRADILY, maxHp, opsOf } from './max-hp-testing'

const TEAM = [setOf('Magikarp', ['Splash'], 1), setOf('Pawmot', ['Splash', 'Revival Blessing'])]

/** The live translation after Pawmot revived Magikarp, which `before` let burn first. */
function revived(before: readonly string[] = []) {
  const moves = ['Splash', 'Tackle', 'Will-O-Wisp']
  const game = new Gen9Game({ p1: TEAM, p2: [setOf('Snorlax', moves)] })
  game.choose('team 12', 'team 1')
  const { request } = game.live.p1
  if (request === undefined) throw new Error('no request is open')
  const { near } = buildBattleScript(game.live.p1.log, 'p1').teams
  const nearMaxHp = startOrder(near, request).map((_, team) =>
    Number(request.side?.pokemon[team]?.condition.split('/')[1]),
  )
  for (const foe of before) game.choose('move 1', foe)
  game.choose('move 1', 'move tackle')
  game.choose('switch 2')
  game.choose('move revivalblessing', 'move splash')
  game.choose('switch 2')
  const script = buildBattleScript(game.live.p1.log, 'p1')
  const { instructions } = translate(script, { nearMaxHp, live: true })
  const ops = instructions.map(({ instruction }) => instruction)
  const at = ops.findIndex(
    (op) => op.op === 'print' && op.text.includes('was revived and is ready'),
  )
  const burnt = game.live.p1.log.includes('|-status|p1a: Magikarp|brn')
  return { before: ops.slice(Math.max(0, at - 2), at), max: nearMaxHp[0] ?? 0, burnt }
}

const cured = { op: 'status', side: 'near', slot: 0, status: 'none' }

describe('a revival in live play', () => {
  it('writes half the maximum to the slot before the line', () => {
    const { before, max } = revived()
    const half = maxHp('near', 0, max, Math.floor(max / 2))

    expect(max).toBeGreaterThan(1)
    expect(before.at(-1)).toEqual(half)
  })

  it('clears a burn the Pokémon fainted with', () => {
    const { before, max, burnt } = revived(['move willowisp'])

    expect(burnt).toBe(true)
    expect(before).toEqual([maxHp('near', 0, max, Math.floor(max / 2)), cured])
  })
})

describe('a revival in a replay', () => {
  const heal = (side: string, hp: string) =>
    `|-heal|${side}: Tyranitar|${hp}|[from] move: Revival Blessing`
  const scene = (hp: string) =>
    opsOf(
      battle(
        9,
        ['|start', CRADILY, '|switch|p2a: Tyranitar|Tyranitar, M|100/100'],
        [
          '|-damage|p2a: Tyranitar|0 fnt',
          '|faint|p2a: Tyranitar',
          '|switch|p2a: Metagross|Metagross|100/100',
          heal('p2', hp),
        ],
      ),
    )

  it('writes the foe’s half on the scale of 100', () => {
    expect(scene('50/100').at(-1)).toEqual(maxHp('far', 0, 100, 50))
  })
})
