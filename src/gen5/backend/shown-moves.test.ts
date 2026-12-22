import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build.ts'
import { buildLiveReplay, liveStart } from './live-replay.ts'
import { LiveGame, setOf } from './live-testing.ts'
import { type Bar, MenuModel } from './menu-testing.ts'
import { nameOfNumber } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

/** A foe, its moves, and what else the set holds. */
type Foe = readonly [species: string, moves: readonly string[], ability?: string]

const OWN = ['Psychic', 'Splash', 'Seismic Toss', 'Mimic']

/** The bars on the moves of the player's lead after each of `turns`, as each side chooses them. */
function barsAfter(
  foes: readonly Foe[],
  turns: readonly (readonly [string, string])[],
  own: readonly string[] = OWN,
) {
  const none = { hp: 252, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }
  const sets = foes.map(([species, moves, ability = '']) =>
    setOf(species, moves, { ability, evs: { ...none, spe: 252 } }),
  )
  const blissey = setOf('Blissey', own, { ability: 'Natural Cure', evs: none })
  const game = new LiveGame({ p1: [blissey], p2: sets })
  const turn = (near: string, far: string) => {
    game.battle.choose('p1', near)
    game.battle.choose('p2', far)
    game.battle.sendUpdates()
  }
  turn('default', 'default')
  const { request, log } = game.live.p1
  if (request?.requestType !== 'move') throw new Error('no request for a move')
  const start = liveStart(buildBattleScript(log, 'p1'), request, NUMBERS, 'battle-1')
  return turns.map(([near, far]) => {
    turn(near, far)
    const menu = new MenuModel(NUMBERS, start)
    menu.follow(buildLiveReplay(buildBattleScript(game.live.p1.log, 'p1'), NUMBERS, start).blocks)
    const barred: [string | undefined, Bar][] = []
    for (const [move, bar] of menu.barsAt(0))
      if (bar) barred.push([nameOfNumber('move', move), bar])
    return barred
  })
}

const by = (...moves: string[]) => moves.map((move) => [move, 'Imprison'])

describe("the moves that a foe's Imprison seals", () => {
  // Scene: Alakazam used Splash, seals with Imprison, and uses Psychic a turn later; it never shows
  // Seismic Toss.
  it('seals the moves the log has shown; a later one from its own block on', () => {
    const alakazam: Foe = ['Alakazam', ['Splash', 'Imprison', 'Psychic', 'Seismic Toss']]
    const turns = [
      ['move 2', 'move 1'],
      ['move 2', 'move 2'],
      ['move 4', 'move 3'],
    ] as const
    expect(barsAfter([alakazam], turns)).toEqual([[], by('Splash'), by('Psychic', 'Splash')])
  })

  // Scene: Blissey picks Psychic in the turn Alakazam seals it, so the log says that Alakazam
  // knows it.
  it('a barred try shows that the user of Imprison knows the move', () => {
    const alakazam: Foe = ['Alakazam', ['Imprison', 'Psychic', 'Recover']]
    expect(barsAfter([alakazam], [['move 1', 'move 1']])).toEqual([by('Psychic')])
  })

  // Scene: Mew seals, then turns into Blissey: it no longer knows its own Splash.
  it('seals nothing once its user transformed', () => {
    const mew: Foe = ['Mew', ['Splash', 'Imprison', 'Transform']]
    const turns = [
      ['move 3', 'move 1'],
      ['move 3', 'move 2'],
      ['move 3', 'move 3'],
    ] as const
    expect(barsAfter([mew], turns)).toEqual([[], by('Splash'), []])
  })

  // Scene: Mew turns into Blissey and seals with the Imprison it copied. The client still holds
  // the moves Mew had before, so it seals none.
  it('seals nothing by a user that transformed before', () => {
    const mew: Foe = ['Mew', ['Splash', 'Transform']]
    const turns = [
      ['move 2', 'move 1'],
      ['move 2', 'move 2'],
      ['move 2', 'move 1'],
    ] as const
    expect(barsAfter([mew], turns, ['Imprison', 'Splash'])).toEqual([[], [], []])
  })

  // Scene: Smeargle mimics Seismic Toss, which takes Mimic's place until it leaves.
  it('leaves out Mimic and the move it took', () => {
    const smeargle: Foe = ['Smeargle', ['Mimic', 'Imprison', 'Splash', 'Whirlwind']]
    const turns = [
      ['move 3', 'move 3'],
      ['move 3', 'move 1'],
      ['move 2', 'move 2'],
      ['move 2', 'move 1'],
    ] as const
    expect(barsAfter([smeargle], turns).at(-1)).toEqual(by('Splash'))
  })

  // Scene: Smeargle mimics Splash and uses it, so the Imprison it uses last is the fifth move that
  // the log shows of it.
  it('counts every move of its own beside the one Mimic took', () => {
    const smeargle: Foe = ['Smeargle', ['Mimic', 'Recover', 'Imprison', 'Whirlwind']]
    const turns = [
      ['move 1', 'move 2'],
      ['move 1', 'move 1'],
      ['move 1', 'move 1'],
      ['move 1', 'move 4'],
      ['move 1', 'move 3'],
    ] as const
    expect(barsAfter([smeargle], turns, ['Splash', 'Imprison']).at(-1)).toEqual(by('Imprison'))
  })

  // Scene: Heal Block stops the Recover that Mew's Snatch took, and the line names Mew.
  it('counts no move that Snatch took and Heal Block stopped', () => {
    const mew: Foe = ['Mew', ['Imprison', 'Snatch']]
    const turns = [
      ['move 1', 'move 1'],
      ['move 2', 'move 1'],
      ['move 3', 'move 2'],
    ] as const
    expect(barsAfter([mew], turns, ['Splash', 'Heal Block', 'Recover'])).toEqual([[], [], []])
  })

  // Scene: Zoroark comes in as Alakazam, uses Psychic and leaves; the real Alakazam does not know
  // Psychic.
  it('counts no move of an earlier stay where the foe brings a Zoroark', () => {
    const foes: Foe[] = [
      ['Zoroark', ['Psychic'], 'Illusion'],
      ['Slowbro', ['Splash']],
      ['Alakazam', ['Imprison', 'Splash']],
    ]
    const turns = [
      ['move 2', 'move 1'],
      ['move 2', 'switch 2'],
      ['move 2', 'switch 3'],
      ['move 3', 'move 1'],
      ['move 3', 'move 2'],
    ] as const
    expect(barsAfter(foes, turns).slice(-2)).toEqual([[], by('Splash')])
  })
})

it('seals nothing by a foe that did not use Imprison', () => {
  expect(barsAfter([['Alakazam', ['Splash', 'Psychic']]], [['move 2', 'move 1']])).toEqual([[]])
})
