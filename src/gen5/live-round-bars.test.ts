// What the player's picks answer where Black 2's menu bars moves (#226): the Struggle that the game
// picks by itself, and the one move of a locked Pokémon. The battles start in @pkmn/sim, and the
// lines of each scene follow by hand.
import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../script/build'
import { liveStart } from './backend/live-replay'
import { setOf, startedBattle } from './backend/live-testing'
import { gen5Move } from './backend/names'
import { REPLAY_NUMBERS } from './backend/replay.fixtures'
import { setupOf } from './backend/slots'
import { liveAnswer, nearParty } from './live-round'
import type { MenuPick } from './menu'

type Active = NonNullable<Protocol.MoveRequest['active'][number]>

/** A battle at its first menu, whose request `change` can change for the player's left Pokémon and
 * whose log can go on with lines. */
function battle(style: 'single' | 'double') {
  const format = style === 'double' ? 'gen5doublescustomgame' : 'gen5customgame'
  const near = ['Dragonite', 'Togekiss', 'Skarmory'].map((species) =>
    setOf(species, ['Outrage', 'Earthquake', 'Roost'], { level: 100 }),
  )
  const far = ['Mew', 'Blissey', 'Snorlax'].map((species) => setOf(species, ['Splash']))
  const { game } = startedBattle({ p1: near, p2: far }, { format })
  const { log, request } = game.live.p1
  if (request?.requestType !== 'move') throw new Error('p1 has no move to choose')
  const start = liveStart(buildBattleScript(log, 'p1'), request, REPLAY_NUMBERS, 'battle-1')
  const setup = setupOf(REPLAY_NUMBERS.battle, style === 'double')
  return {
    answer: (
      change: Partial<Active>,
      picks: readonly MenuPick[],
      lines: readonly string[] = [],
    ) => {
      const script = buildBattleScript([log, ...lines, ''].join('\n'), 'p1')
      const { species: held, lockBars } = nearParty(script, start)
      const active = request.active.map((one, at) => (at === 0 ? { ...one, ...change } : one))
      const given = liveAnswer({ ...request, active } as Protocol.Request, picks, {
        ...{ held, lockBars, setup },
      })
      return 'choice' in given ? given.choice.split('|')[0] : given
    },
  }
}

const move = (name: string, target?: number): MenuPick => ({
  kind: 'move',
  move: gen5Move(name),
  ...(target === undefined ? {} : { target }),
})
const listed = (...names: string[]) =>
  names.map((name) => ({ move: name, id: name.toLowerCase() })) as unknown as Active['moves']

// Scene: every move of Dragonite is barred, so the game picks Struggle by itself. Showdown offers
// Struggle alone; or where a foe's Imprison bars them, it lists the moves with a hint and takes any
// free one for Struggle.
describe('the Struggle that the game picks by itself', () => {
  const { answer } = battle('single')
  const [first, ...rest] = [
    { move: 'Outrage', id: 'outrage', pp: 5, maxpp: 5, target: 'randomNormal', disabled: true },
    { move: 'Earthquake', id: 'earthquake', pp: 5, maxpp: 5, target: 'allAdjacent' },
  ]
  const moves = [first, ...rest] as unknown as Active['moves']

  it('goes out as the one move Showdown offers', () => {
    expect(answer({ moves: listed('Struggle') }, [move('Struggle')])).toBe('move 1')
  })

  it('goes out as a free move where the bars are hidden', () => {
    expect(answer({ moves, maybeDisabled: true }, [move('Struggle')])).toBe('move 2')
  })

  it('stops the battle by name where Showdown bars nothing', () => {
    expect(() => answer({ moves }, [move('Struggle')])).toThrow(/Struggle/)
  })

  it('takes a target in a double where the free move needs one', () => {
    const spin = { move: 'Rapid Spin', id: 'rapidspin', pp: 5, maxpp: 5, target: 'normal' }
    const aimed = [spin, ...rest] as unknown as Active['moves']
    const hinted = { moves: aimed, maybeDisabled: true }
    expect(battle('double').answer(hinted, [move('Struggle'), move('Earthquake')])).toMatch(
      /^move 1 1, move 2$/,
    )
  })
})

// Scene: Dragonite is locked into Outrage. The game knows no lock, so its bars hold in the menu,
// and the player may never reach the one move that Showdown takes.
describe('the move of a lock that the game may bar', () => {
  const { answer } = battle('single')
  const DRAGO = 'p1a: Dragonite'
  const MEW = 'p2a: Mew'
  const OUTRAGE = { moves: listed('Outrage'), trapped: true }
  const picked = (...lines: string[]) => answer(OUTRAGE, [move('Earthquake')], lines)

  it.each([
    ['Torment', `|-start|${DRAGO}|Torment`],
    ['Disable', `|-start|${DRAGO}|Disable|Outrage`],
    ["a foe's Imprison", `|-start|${MEW}|move: Imprison`],
  ])('any pick stands for it under %s', (_, line) => {
    expect(picked(line)).toBe('move 1')
  })

  it('the game’s own Struggle stands for it', () => {
    expect(answer(OUTRAGE, [move('Struggle')])).toBe('move 1')
  })

  it.each([
    ['no bar stands', []],
    ['Torment ended', [`|-start|${DRAGO}|Torment`, `|-end|${DRAGO}|Torment`]],
    [
      'the foe that sealed left',
      [`|-start|${MEW}|move: Imprison`, '|switch|p2a: Blissey|Blissey, F|100/100'],
    ],
    ['its own Imprison stands', [`|-start|${DRAGO}|move: Imprison`]],
  ])('another pick is refused where %s', (_, lines) => {
    expect(picked(...lines)).toEqual({ reason: 'locked', place: 0 })
  })
})
