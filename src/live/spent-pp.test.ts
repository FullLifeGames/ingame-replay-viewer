// The PP that the log spent for each member of the player's party (#271), against the PP that the
// simulator keeps for it.
import type { PokemonSet } from '@pkmn/sim'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { randomBattle, type RandomPair } from '../../scripts/live-random-teams'
import { playRandom } from '../gen3/live-random-testing'
import { Gen9Game, setOf } from '../gen3/live-sim-testing'
import { buildBattleScript } from '../script/build'
import { spentPp } from './spent-pp'
import { trueLog } from './true-log'
import { type Truth, truthAfter, truthOf } from './truth'

/** Follows the player's side of a game, as far as its requests settle who came in. */
class Follower {
  private truth: Truth | undefined
  private log = ''

  /** The true log of the battle as it stands, or the one before while it is in doubt. */
  read(game: Gen9Game): string {
    const live = game.live.p1
    if (this.truth === undefined) {
      if (live.request?.requestType !== 'move') return this.log
      this.truth = truthOf(live)
    } else {
      const next = truthAfter(this.truth, live)
      if (next === undefined) return this.log
      this.truth = next
    }
    this.log = trueLog(this.truth, live.log).log
    return this.log
  }
}

/** The spent PP of each member whose moves the log counts, beside the simulator's. */
function compare(game: Gen9Game, log: string) {
  const { near } = buildBattleScript(log, 'p1').teams
  const counted = spentPp(log, 'p1')
  return game.spentBy('p1').flatMap(({ name, moves }) => {
    const member = near.findIndex((one) => one.name === name)
    if (member === -1) return []
    const ours = counted(
      member,
      moves.map(({ id }) => id),
    )
    return [{ name, ours: [...ours], theirs: moves.map(({ spent }) => spent) }]
  })
}

/** A game of the two parties, each with its Team Preview, where there is one, answered in the
 * parties' order. */
function game(near: PokemonSet[], far: PokemonSet[], format = 'gen9customgame'): Gen9Game {
  const battle = new Gen9Game({ p1: near, p2: far }, format)
  const order = (team: PokemonSet[]) => `team ${team.map((_, at) => at + 1).join('')}`
  if (battle.live.p1.request?.requestType === 'team') battle.choose(order(near), order(far))
  return battle
}

/** The spent PP of each of the player's members after `turns`, which the simulator agrees with. */
function played(battle: Gen9Game, turns: readonly (readonly [string, string?])[]) {
  const follower = new Follower()
  let log = follower.read(battle)
  for (const [p1, p2] of turns) {
    battle.choose(p1, p2)
    log = follower.read(battle)
  }
  const rows = compare(battle, log)
  for (const { name, ours, theirs } of rows) expect([name, ours]).toEqual([name, theirs])
  return Object.fromEntries(rows.map(({ name, ours }) => [name, ours]))
}

const withAbility = (set: PokemonSet, ability: string): PokemonSet => ({ ...set, ability })
const withItem = (set: PokemonSet, item: string): PokemonSet => ({ ...set, item })

const SUICUNE = withAbility(setOf('Suicune', ['Calm Mind']), 'Pressure')

describe('the PP that the log spent (#271)', () => {
  it('counts a move twice against Pressure', () => {
    const battle = game(
      [setOf('Mewtwo', ['Psystrike', 'Splash'])],
      [withAbility(setOf('Zapdos', ['Splash']), 'Pressure')],
    )

    expect(played(battle, [['move 1', 'move 1']])).toEqual({ Mewtwo: [2, 0] })
  })

  it('counts a locked move once, and keeps what a member spent on the bench', () => {
    const battle = game(
      [setOf('Dragonite', ['Outrage']), setOf('Snorlax', ['Splash'])],
      [setOf('Skarmory', ['Splash'])],
    )

    const turns = [
      ['move 1', 'move 1'],
      ['move 1', 'move 1'],
    ] as const
    expect(played(battle, turns)).toMatchObject({ Dragonite: [1] })
  })

  it('counts the calling move, and not the called one', () => {
    const battle = game(
      [setOf('Snorlax', ['Sleep Talk', 'Splash'])],
      [setOf('Breloom', ['Spore', 'Splash'])],
    )

    const turns = [
      ['move 2', 'move 1'],
      ['move 1', 'move 2'],
    ] as const
    expect(played(battle, turns)).toEqual({ Snorlax: [1, 0] })
  })

  it('takes off what a Leppa Berry gave back', () => {
    const near = withItem(setOf('Mewtwo', ['Trick Room', 'Splash']), 'Leppa Berry')
    const battle = game([near], [setOf('Chansey', ['Splash'])])
    const eight = Array.from({ length: 8 }, () => ['move 1', 'move 1'] as const)

    expect(played(battle, [...eight, ['move 1', 'move 1']])).toEqual({ Mewtwo: [1, 0] })
  })

  it('counts what Spite took', () => {
    const battle = game([setOf('Mewtwo', ['Psystrike'])], [setOf('Skarmory', ['Spite', 'Splash'])])

    const turns = [['move 1', 'move 1']] as const
    expect(played(battle, turns)).toEqual({ Mewtwo: [5] })
  })

  it('counts nothing for the moves that a copy by Transform uses', () => {
    const battle = game(
      [setOf('Mew', ['Transform', 'Splash'])],
      [setOf('Snorlax', ['Splash', 'Tackle'])],
    )

    const turns = [
      ['move 1', 'move 1'],
      ['move 2', 'move 1'],
    ] as const
    expect(played(battle, turns)).toEqual({ Mew: [1, 0] })
  })

  it('counts what a copy by Transform spent of the copied moves until it leaves', () => {
    const near = [setOf('Mew', ['Transform', 'Tackle']), setOf('Chansey', ['Splash'])]
    const battle = game(near, [setOf('Snorlax', ['Splash', 'Tackle'])])
    const copied = () => spentPp(battle.live.p1.log).copied?.(0, ['Splash', 'Tackle'])

    battle.choose('move 1', 'move 1')
    expect(copied()).toEqual([0, 0])
    battle.choose('move 2', 'move 1')
    expect(copied()).toEqual([0, 1])
    battle.choose('switch 2', 'move 1')
    expect(copied()).toBeUndefined()
  })

  it('counts a Pursuit that catches a switching foe', () => {
    const battle = game(
      [setOf('Tyranitar', ['Pursuit', 'Splash'])],
      [setOf('Gengar', ['Splash']), setOf('Snorlax', ['Splash'])],
      'gen9nationaldex',
    )

    expect(played(battle, [['move 1', 'switch 2']])).toEqual({ Tyranitar: [1, 0] })
  })

  // In Gen 3 no line names a foe's Pressure, so the species tells it.
  it('counts a move twice against a Pressure that only the species shows, in Gen 3', () => {
    const battle = game([setOf('Snorlax', ['Body Slam'])], [SUICUNE], 'gen3customgame')

    expect(battle.live.p1.log).not.toContain('Pressure')
    expect(played(battle, [['move 1', 'move 1']])).toEqual({ Snorlax: [2] })
  })

  it('counts a disguised Zoroark’s move for the Zoroark', () => {
    const zoroark = withAbility(setOf('Zoroark', ['Dark Pulse', 'Splash']), 'Illusion')
    const battle = game([zoroark, setOf('Snorlax', ['Tackle'])], [setOf('Chansey', ['Splash'])])

    expect(played(battle, [['move 1', 'move 1']])).toEqual({ Zoroark: [1, 0], Snorlax: [0] })
  })

  it('counts a Max Move for the move of its type, and Max Guard for a status move', () => {
    const moves = ['Splash', 'Flamethrower', 'Surf']
    const battle = game(
      [setOf('Charizard', moves)],
      [setOf('Chansey', ['Splash'])],
      'gen8customgame',
    )

    const turns = [
      ['move 3 dynamax', 'move 1'],
      ['move 1', 'move 1'],
      ['move 2', 'move 1'],
    ] as const
    expect(played(battle, turns)).toEqual({ Charizard: [1, 1, 1] })
  })

  it('counts a Max Move of an ability’s type for the Normal attack', () => {
    const near = withAbility(setOf('Sylveon', ['Splash', 'Hyper Voice']), 'Pixilate')
    const battle = game([near], [setOf('Chansey', ['Splash'])], 'gen8customgame')

    expect(played(battle, [['move 2 dynamax', 'move 1']])).toEqual({ Sylveon: [0, 1] })
  })

  it('counts a Z-Move for the move of its type', () => {
    const near = withItem(setOf('Charizard', ['Splash', 'Flamethrower']), 'Firium Z')
    const battle = game([near], [setOf('Chansey', ['Splash'])], 'gen7customgame')

    expect(played(battle, [['move 2 zmove', 'move 1']])).toEqual({ Charizard: [0, 1] })
  })
})

describe('the PP of random battles (#271)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  // Seeds without two moves of one type under Dynamax, which the log does not tell apart.
  it.each<[RandomPair, number]>([
    ['plain', 1],
    ['plainDouble', 2],
    ['ownZoroark', 1],
    ['revival', 1],
    ['plain8', 1],
  ])('agrees with the simulator at each request of %s, seed %i', (pair, seed) => {
    const follower = new Follower()
    const wrong: string[] = []
    let compared = 0
    const offer = Reflect.get<Gen9Game, 'offer'>(Gen9Game.prototype, 'offer')
    vi.spyOn(Gen9Game.prototype, 'offer').mockImplementation(function (
      this: Gen9Game,
      who,
      choice,
    ) {
      if (who === 'p1') {
        for (const { name, ours, theirs } of compare(this, follower.read(this))) {
          compared += theirs.length
          if (ours.join() !== theirs.join()) wrong.push(`${name}: ${ours.join()} ${theirs.join()}`)
        }
      }
      return offer.call(this, who, choice)
    })
    const { format, teams } = randomBattle(pair)

    playRandom(format, teams, seed)

    expect(wrong).toEqual([])
    expect(compared).toBeGreaterThan(100)
  })
})
