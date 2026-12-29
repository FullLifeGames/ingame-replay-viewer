import { PRNG } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { membersOf } from '../../live/truth'
import { buildBattleScript } from '../../script/build'
import { unshownFoes } from './live-party'
import { choose, type Foe, NEAR, randomGame, RandomView, shownNames } from './live-random-testing'
import { meetFoes, randomStart, wholeNear } from './live-random'
import { refusalOf } from './live-refusal'
import { buildLiveReplay, liveStart } from './live-replay'
import { LIVE_TEAMS, type LiveGame, playRound, startedBattle } from './live-testing'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures'

// Every number of the game is invented (replay.fixtures.ts). The battles run in @pkmn/sim's
// gen5randombattle, whose log has no Team Preview; the player is p1.

const HIDDEN = 'Unown'
const SIX: readonly Foe[] = ['unfezant', 'pelipper', 'jellicent', 'rotom', 'ditto', 'golem']
const ID = 'battle-gen5randombattle-1'

/** The player's script of `game`, its near team whole, and its first request's members. */
function scriptOf(game: LiveGame) {
  const { log, request } = game.live.p1
  if (request?.requestType !== 'move') throw new Error('p1 has no move to pick')
  const script = wholeNear(buildBattleScript(log, 'p1'), membersOf(request.side.pokemon))
  return { script, request }
}

// Scene: the first menu of a Random Battle. The log has shown the two leads alone.
describe('the start of a Random Battle', () => {
  it('holds the foe that has shown and a placeholder for each one still hidden', () => {
    const view = new RandomView().follow(randomGame(SIX))
    expect(view.far()).toEqual(['Unfezant', ...Array.from({ length: 5 }, () => HIDDEN)])
    expect(view.joined()).toEqual([])
    expect(view.replay?.parties.opponent).toHaveLength(6)
  })

  it('counts a smaller team by the log’s team size', () => {
    const view = new RandomView().follow(randomGame(['unfezant', 'golem', 'ditto']))
    expect(view.far()).toEqual(['Unfezant', HIDDEN, HIDDEN])
  })

  it('holds the player’s whole team in the request’s order', () => {
    const { teams } = scriptOf(randomGame(SIX)).script
    expect(teams.near.map(({ species }) => species)).toEqual(NEAR.map(({ species }) => species))
    const view = new RandomView().follow(randomGame(SIX))
    const near = view.start?.teams.parties.near ?? []
    expect(near.map(({ species, level }) => `${species} ${String(level)}`)).toEqual(
      NEAR.map(({ species, level }) => `${species} ${String(level)}`),
    )
    expect(view.start?.parties.order.near).toEqual([0, 1, 2, 3, 4, 5])
  })

  // Scene: the page comes to the battle after two foes have shown.
  it('holds every foe that a later log has shown', () => {
    const game = randomGame(SIX)
    choose(game, 'move 1', 'move 1')
    const { script, request } = scriptOf(game)
    const { far } = randomStart(script, request, NUMBERS, ID).teams.parties
    const species = far.map((mon) => mon.species)
    expect(species.slice(2)).toEqual([HIDDEN, HIDDEN, HIDDEN, HIDDEN])
    expect(script.teams.far.map((mon) => mon.species)).toEqual(species.slice(0, 2))
  })

  it('gives a foe the experience of its level', () => {
    const view = new RandomView().follow(randomGame(['golem', 'ditto']))
    const rate = NUMBERS.growth.rates.golem ?? ''
    expect(view.replay?.parties.opponent[0]?.exp).toBe(NUMBERS.growth.exp[rate]?.[86])
  })

  it('refuses another generation by its kind, and a log without a foe or its team’s size', () => {
    const { script, request } = scriptOf(randomGame(SIX))
    const start = (changed: Partial<typeof script>) => () =>
      randomStart({ ...script, ...changed }, request, NUMBERS, ID)
    expect(refusalOf(start({ gen: 4 }))).toEqual({ kind: 'gen', gen: 4 })
    expect(start({ teams: { ...script.teams, far: [] } })).toThrow('no far lead')
    const events = script.events.filter(
      (event) => event.kind !== 'teamSize' || event.side === 'near',
    )
    expect(start({ events })).toThrow('the log names no size of the far team')
  })
})

// Scene: Roar drags out a foe, the foe switches, and a KO brings the next one in.
describe('the foes that join', () => {
  const game = randomGame(SIX, '6,7,7,7')
  const view = new RandomView().follow(game)
  const parties: string[][] = [view.far()]
  const round = (near: string | undefined, far: string | undefined) => {
    choose(game, near, far)
    view.follow(game)
    parties.push(view.far())
  }
  /** The place of `species` in the foe's party of Showdown now. */
  const place = (species: string) => {
    const mons = game.live.p2.request?.side?.pokemon ?? []
    return String(mons.findIndex((mon) => mon.speciesForme === species) + 1)
  }
  round('move roar', 'move 1')
  const next = ['Pelipper', 'Jellicent'].find((name) => !view.far().includes(name)) ?? ''
  round('move rest', `switch ${place(next)}`)
  // Thunderbolt until the foe's Pokémon is down.
  for (let turn = 0; turn < 12 && game.live.p2.request?.requestType === 'move'; turn += 1) {
    const { active } = game.live.p1.request as { active?: { moves: { id: string }[] }[] }
    const bolt = active?.[0]?.moves.some(({ id }) => id === 'thunderbolt')
    round(bolt ? 'move thunderbolt' : 'move 1', 'move 1')
  }
  const last =
    (['Unfezant', 'Golem'] as const).find((name) => !view.far().includes(name)) ?? 'Golem'
  round(undefined, `switch ${place(last)}`)

  it('take the next slots in the order the log shows them', () => {
    const names = shownNames(game)
    expect(names.length).toBeGreaterThanOrEqual(4)
    expect(game.live.p1.log).toMatch(/^\|drag\|p2a/m)
    expect(game.live.p1.log).toMatch(/^\|faint\|p2a/m)
    const shown = view.far().filter((species) => species !== HIDDEN)
    expect(shown.map((species) => species.replace('-Wash', ''))).toEqual(names)
    expect(view.joined()).toEqual(shown.slice(1))
    expect(view.joins.flat().map(({ slot }) => slot)).toEqual(shown.slice(1).map((_, i) => i + 1))
  })

  // `RandomView` throws where a build changes a block that was played.
  it('leave every slot that was taken and every block that was played as they were', () => {
    parties.slice(1).forEach((party, i) => {
      const before = (parties[i] ?? []).filter((species) => species !== HIDDEN)
      expect(party.slice(0, before.length)).toEqual(before)
    })
    expect(view.blocks.length).toBeGreaterThan(5)
  })

  it('carry the Pokémon that the replay writes for their slot', () => {
    for (const { slot, species, written } of view.joins.flat()) {
      expect(written).toEqual(view.replay?.parties.opponent[slot])
      expect(written).toMatchObject({ hp: 100, maxHp: 100 })
      expect(view.start?.teams.parties.far[slot]?.species).toBe(species)
    }
  })

  it('list no set of a placeholder at the battle’s end', () => {
    const script = buildBattleScript(game.live.p1.log, 'p1')
    const { start } = view
    if (start === undefined) throw new Error('no start')
    const rows = unshownFoes(script, start.teams)
    expect(rows.filter(({ detail }) => detail.includes(HIDDEN))).toEqual([])
  })
})

// Scene: a foe's Zoroark comes in as the Golem behind it, and Rapid Spin ends the disguise.
describe('a foe’s Zoroark', () => {
  it('takes the slot after the Pokémon it poses as, both in one round', () => {
    const game = randomGame(['unfezant', 'zoroark', 'golem'])
    const view = new RandomView().follow(game)
    choose(game, 'move rapidspin', 'switch 2')
    view.follow(game)
    expect(game.live.p1.log).toMatch(/^\|replace\|p2a: Zoroark/m)
    expect(view.far()).toEqual(['Unfezant', 'Golem', 'Zoroark'])
    expect(view.joined()).toEqual(['Golem', 'Zoroark'])
  })
})

// Scene: a foe's Ditto turns into your Raikou as it comes in.
describe('a foe’s Ditto with Imposter', () => {
  it('joins as Ditto', () => {
    const game = randomGame(['unfezant', 'ditto', 'golem'])
    const view = new RandomView().follow(game)
    choose(game, 'move rest', 'switch 2')
    view.follow(game)
    expect(game.live.p1.log).toMatch(/^\|-transform\|p2a: Ditto/m)
    const [join] = view.joins.flat()
    expect(join).toMatchObject({ slot: 1, species: 'Ditto' })
    expect(join?.written.level).toBe(88)
  })
})

describe('a foe past the team’s size', () => {
  it('stops by the names of all', () => {
    const { script, request } = scriptOf(randomGame(['unfezant', 'golem']))
    const start = randomStart(script, request, NUMBERS, ID)
    const [lead] = script.teams.far
    if (lead === undefined) throw new Error('no lead')
    const far = [lead, { ...lead, species: 'Golem' }, { ...lead, species: 'Jellicent' }]
    const more = { ...script, teams: { ...script.teams, far } }
    expect(() => meetFoes(more, start, NUMBERS)).toThrow(
      'the log shows 3 foes of a team of 2: Unfezant, Golem, Jellicent',
    )
  })
})

// Scene: seeded battles of the whole teams, played to their end by drawn picks.
describe('a whole Random Battle', () => {
  const foxes: readonly Foe[] = ['unfezant', 'pelipper', 'zoroark', 'ditto', 'rotom', 'jellicent']
  it.each([
    [1, SIX],
    [2, SIX],
    [3, foxes],
    [4, foxes],
  ])('of seed %i keeps every slot and block', (seed, foes) => {
    const game = randomGame(foes, `${String(seed) as `${number}`},7,7,7`)
    const prng = new PRNG(`${String(seed) as `${number}`},7,7,7`)
    const view = new RandomView().follow(game)
    for (let round = 0; round < 150 && !game.battle.ended; round += 1) {
      playRound(game, prng)
      view.follow(game)
    }
    const shown = view.far().filter((species) => species !== HIDDEN)
    expect(shown.map((species) => species.replace('-Wash', ''))).toEqual(shownNames(game))
    expect(view.joined()).toEqual(shown.slice(1))
  })
})

// Scene: a battle of Gen 5 OU, whose Team Preview shows every foe before the first turn.
describe('a battle with Team Preview', () => {
  it('stays as it is: no whole team to make, no foe to join, the same start and replay', () => {
    const { script, request } = startedBattle(LIVE_TEAMS, { format: 'gen5ou' })
    expect(wholeNear(script, membersOf(request.side.pokemon))).toBe(script)
    const start = liveStart(script, request, NUMBERS, ID)
    const met = meetFoes(script, start, NUMBERS)
    expect(met.start).toBe(start)
    expect(met.slots).toEqual([])
    expect(start.teams.parties.far.map(({ species }) => species)).not.toContain(HIDDEN)
    expect(buildLiveReplay(script, NUMBERS, met.start)).toEqual(
      buildLiveReplay(script, NUMBERS, start),
    )
  })

  // The page starts the other battles with randomStart, by their format (live-joins.ts).
  it('is all that liveStart takes', () => {
    const { script, request } = scriptOf(randomGame(SIX))
    expect(refusalOf(() => liveStart(script, request, NUMBERS, ID))).toEqual({ kind: 'preview' })
  })
})
