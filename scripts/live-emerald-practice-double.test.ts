import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { Gen9Game } from '../src/gen3/live-sim-testing.ts'
import { POSITION } from '../src/gen3/stream/format.ts'
import {
  askedPlaces,
  doubleActor,
  DoubleRound,
  nameAt,
  roomDoubleAct,
  standingOf,
} from './live-emerald-practice-double.ts'
import { runFormat, type RunFormat } from './live-emerald-practice-options.ts'
import { pickChoice, seededRandom } from './live-opponent.ts'
import { backKeys } from './wasm-run-choose-keys.ts'
import { PRACTICE_TEAMS } from './live-teams.ts'

/** Whole battles take a few seconds beside other specs. */
const BATTLES_MS = 60_000

const bare = (choice: string) => choice.replace(/\|.*$/, '')

const teamsOf = (format: string) => PRACTICE_TEAMS.filter((team) => team.format === format)

function gameOf(format: RunFormat, rolls: number) {
  const [near, far] = teamsOf(format).map(({ sets }) => [...sets])
  if (near === undefined || far === undefined) throw new Error(`no two teams of ${format}`)
  const seed = `${String(rolls) as `${number}`},2,3,4` as const
  const game = new Gen9Game({ p1: near, p2: far }, format, seed)
  const leads = runFormat(format).leads.map((place) => String(place + 1))
  game.offer('p1', `team ${leads.join('')}`)
  game.offer('p2', 'team 1')
  return { game, species: near.map(({ species }) => species) }
}

function foeAnswers(game: Gen9Game, random: () => number): void {
  const { request } = game.live.p2
  if (!game.waitsFor('p2') || request === undefined) return
  if (!game.offer('p2', bare(pickChoice(request, random) ?? ''))) game.offer('p2', 'default')
}

/** One whole battle as the run plays it; gives what its menus and choices held. Throws on a choice
 * that the simulator refuses. */
function played(format: RunFormat, rolls: number): Set<string> {
  const { game, species } = gameOf(format, rolls)
  const foe = seededRandom(rolls)
  const actor = doubleActor(species, rolls)
  const seen = new Set<string>()
  for (let menu = 0; game.winner === undefined && menu < 400; menu += 1) {
    const { request, log } = game.live.p1
    if (game.waitsFor('p1') && request !== undefined) {
      const act = actor(request, log)
      expect(act.name).toBe(request.side?.pokemon[act.place]?.name)
      seen.add(`${act.kind} ${String(act.place)}`)
      if (act.keys.want.gimmick) seen.add('tera')
      if (act.choice !== undefined) game.choose(bare(act.choice))
    }
    foeAnswers(game, foe)
  }
  expect(game.winner).toBeDefined()
  return seen
}

// Scene: the run through the add-on plays a double, a menu for each Pokémon and one answer (#251).
describe('the near side’s picks of the run in a double (#251)', () => {
  it.each(['gen9doublesou', 'gen9vgc2025regi'] as const)(
    'answer each request of %s as the simulator takes it, with every scene over six battles',
    (format) => {
      const seen = new Set(Array.from({ length: 6 }, (_, at) => [...played(format, at + 1)]).flat())
      const want = ['move 0', 'move 1', 'switch 0', 'switch 1', 'tera', 'bag 0', 'back 1']
      expect(want.filter((each) => !seen.has(each))).toEqual([])
      expect([...seen].some((each) => each.startsWith('forced'))).toBe(true)
    },
    BATTLES_MS,
  )

  it('leaves the first member of VGC at home and names the party slots of the four', () => {
    const { game, species } = gameOf('gen9vgc2025regi', 1)
    const { request, log } = game.live.p1
    if (request === undefined) throw new Error('no request at turn 1')
    expect(request.side?.pokemon).toHaveLength(4)
    const at = new DoubleRound(species).open(request, log)
    expect(at.choose().order.slice(0, 4).toSorted()).toEqual([0, 1, 2, 3])
    expect(at.place).toBe(0)
    expect(nameAt(at)).toBe(request.side?.pokemon[0]?.name)
    expect(askedPlaces(request)).toEqual([0, 1])
  })
})

// Scene: both near Pokémon fainted and one is left. B in the left list leaves that place empty, and
// the right one gets it (#261).
describe('a way back in the left list of a double’s switch (#261)', () => {
  const species = ['Gogoat', 'Raikou', 'Snorlax']
  const request = {
    requestType: 'switch',
    rqid: 7,
    forceSwitch: [true, true],
    side: {
      id: 'p1',
      pokemon: species.map((name, at) => ({
        name,
        speciesForme: name,
        active: at < 2,
        fainted: at < 2,
      })),
    },
  } as unknown as Protocol.Request

  const last = (round: DoubleRound) => {
    const at = round.open(request, '')
    return round.made(at, roomDoubleAct(at, 'forced', seededRandom(1)))
  }

  it('asks the right place after it, and answers with a pass on the left', () => {
    const round = new DoubleRound(species)
    const left = round.open(request, '')
    expect([left.place, left.choose().back]).toEqual([0, true])
    expect(round.made(left, { kind: 'back', keys: backKeys() })).toBeUndefined()
    const right = round.open(request, '')
    expect([right.place, right.choose().position, right.choose().back]).toEqual([
      1,
      'nearRight',
      true,
    ])
    expect(last(round)).toBe('pass, switch 3|7')
  })

  it('goes back to the left place from the right one', () => {
    const round = new DoubleRound(species)
    const back = { kind: 'back', keys: backKeys() } as const
    round.made(round.open(request, ''), back)
    round.made(round.open(request, ''), back)
    expect(round.open(request, '').place).toBe(0)
    expect(last(round)).toBe('switch 3, pass|7')
  })
})

describe('the Pokémon standing as the run reads them', () => {
  const request = {
    side: {
      id: 'p1',
      pokemon: [{ condition: '100/100' }, { condition: '0 fnt' }],
    },
  } as unknown as Parameters<typeof standingOf>[0]
  const of = (...lines: string[]) => [...standingOf(request, lines.join('\n'))].toSorted()

  it('counts the near side by the request and the foe’s places by the log', () => {
    const both = ['|switch|p2a: A|A|100/100', '|switch|p2b: B|B|100/100']
    expect(of(...both)).toEqual([POSITION.near, POSITION.far, POSITION.farRight].toSorted())
    expect(of(...both, '|faint|p2a: A')).toEqual([POSITION.near, POSITION.farRight].toSorted())
    const swapped = [...both, '|faint|p2a: A', '|swap|p2b: B|0']
    expect(of(...swapped)).toEqual([POSITION.near, POSITION.far].toSorted())
    expect(of(...both, '|faint|p2a: A', '|drag|p2a: C|C|1/1')).toHaveLength(3)
  })
})

// Scene: the run in the battle room plans a double's turns: aimed moves with a Tera, then a switch
// (#251).
describe('the near side’s act in a double in the battle room (#251)', () => {
  const turn = (want: 'aim' | 'switch') => {
    const { game, species } = gameOf('gen9doublesou', 1)
    const { request, log } = game.live.p1
    if (request === undefined) throw new Error('no request at turn 1')
    const round = new DoubleRound(species)
    const random = seededRandom(1)
    const act = () => {
      const at = round.open(request, log)
      return round.made(at, roomDoubleAct(at, want, random))
    }
    expect(act()).toBeUndefined()
    const choice = bare(act() ?? '')
    game.choose(choice)
    return choice.split(', ')
  }

  it('aims both moves at a foe and terastallizes the right Pokémon', () => {
    const [left, right] = turn('aim')
    expect(left).toMatch(/^move [1-4] [12]$/)
    expect(right).toMatch(/^move [1-4] [12] terastallize$/)
  })

  it('switches the left Pokémon and moves the right one', () => {
    const [left, right] = turn('switch')
    expect(left).toMatch(/^switch [3-6]$/)
    expect(right).toMatch(/^move [1-4]/)
    expect(right).not.toContain('terastallize')
  })
})
