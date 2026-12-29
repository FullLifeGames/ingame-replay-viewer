// Emerald plays what Showdown has sent while the other player picks (#265): a request that says to
// wait ends a part with PART_END, the bar says who is waited for, and the next part goes on from
// there. The battles run in @pkmn/sim, and the game is a stand-in.
import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { Gen9Game, setOf } from '../../gen3/live-sim-testing'
import { PICK_WAITS } from '../practice/live-said'
import { atDouble, atFirstMenu, doubleGame, ROOM } from './emerald-testing'
import { EMERALD, moreMovesLine } from './emerald-words'

const mk = (name: string, moves: readonly string[], level = 100): PokemonSet =>
  setOf(name, moves, level)
const holding = (set: PokemonSet, extra: Partial<PokemonSet>): PokemonSet => ({ ...set, ...extra })

const ALICE = ['Psystrike', 'Splash', 'Tackle']
const alice = (lead: PokemonSet = mk('Mewtwo', ALICE)) => [
  lead,
  mk('Snorlax', ['Splash']),
  mk('Blissey', ['Splash']),
]
const bob = (lead: PokemonSet) => [lead, mk('Snorlax', ['Splash']), mk('Umbreon', ['Splash'])]

interface Scene {
  readonly name: string
  readonly mine?: PokemonSet[]
  readonly theirs: PokemonSet[]
  /** The turns before the one that stops. */
  readonly before?: readonly (readonly [string, string])[]
  readonly turn: readonly [string, string]
  /** The first op of the part after the foe's answer. */
  readonly goesOn: string
}

const PASS = ['move 2', 'move 1'] as const
const pivot = (name: string, move: string): Scene => ({
  name: move,
  theirs: bob(mk(name, [move])),
  turn: PASS,
  goesOn: 'withdraw',
})

const SCENES: readonly Scene[] = [
  {
    name: 'a KO',
    theirs: bob(mk('Gengar', ['Splash'], 1)),
    turn: ['move 1', 'move 1'],
    goesOn: 'print',
  },
  pivot('Regieleki', 'U-turn'),
  pivot('Regieleki', 'Volt Switch'),
  pivot('Espeon', 'Baton Pass'),
  pivot('Orthworm', 'Shed Tail'),
  {
    name: 'an Eject Button',
    mine: alice(mk('Snorlax', ['Tackle', 'Splash'])),
    theirs: bob(holding(mk('Snorlax', ['Splash']), { item: 'Eject Button' })),
    turn: ['move 1', 'move 1'],
    goesOn: 'withdraw',
  },
  {
    name: 'an Emergency Exit',
    mine: alice(mk('Mewtwo', ['Seismic Toss', 'Splash'])),
    theirs: bob(holding(mk('Golisopod', ['Splash']), { ability: 'Emergency Exit' })),
    before: [['move 1', 'move 1']],
    turn: ['move 1', 'move 1'],
    goesOn: 'withdraw',
  },
]

/** The page at the held end of `scene`, the foe still to answer. */
function held({ mine = alice(), theirs, before = [], turn }: Scene) {
  const page = atFirstMenu(new Gen9Game({ p1: mine, p2: theirs }, 'gen9ou'))
  for (const [p1, p2] of before) page.play(p1, p2)
  page.play(...turn)
  return page
}

/** The game has played all it holds, and the page looks. */
function stands(page: ReturnType<typeof held>) {
  page.game.plays()
  page.live.tick()
}

/** The foe answers, and the page hears of it. */
function answers(page: ReturnType<typeof held>, choice: string) {
  expect(page.battle.offer('p2', choice)).toBe(true)
  page.feed()
}

describe('a request that says to wait', () => {
  it.each(SCENES)('hands the game the lines up to $name, and goes on after the answer', (scene) => {
    const page = held(scene)
    expect(page.battle.live.p1.request?.requestType).toBe('wait')
    expect(page.game.lastOps().at(-1)).toBe('partEnd')
    expect(page.game.lastOps()).toContain('move')
    // The move still plays, so the line does not give it away.
    page.live.tick()
    expect(page.said.at(-1)).toBe(EMERALD.playing)
    // One instruction before the end.
    page.game.plays(page.game.parts.flat().length - 1)
    page.live.tick()
    expect(page.said.at(-1)).toBe(EMERALD.playing)
    stands(page)
    expect(page.said.at(-1)).toBe(PICK_WAITS)
    const parts = page.game.parts.length
    page.live.tick()
    expect(page.game.parts).toHaveLength(parts)
    answers(page, 'switch 2')
    expect(page.game.parts).toHaveLength(parts + 1)
    expect(page.game.lastOps()[0]).toBe(scene.goesOn)
    expect(page.game.lastOps()).toContain('switchIn')
    expect(page.game.lastOps().at(-1)).toBe('choose')
    expect(page.said.at(-1)).toBe(EMERALD.playing)
  })

  // Scene: the foe's Pawmot revives the Gengar that fell. The foe picks whom to revive.
  it('waits while the foe picks whom to revive', () => {
    const page = atFirstMenu(
      new Gen9Game(
        {
          p1: alice(),
          p2: [
            mk('Gengar', ['Splash'], 1),
            mk('Pawmot', ['Revival Blessing'], 100),
            mk('Snorlax', ['Splash']),
          ],
        },
        'gen9ou',
      ),
    )
    page.play('move 1', 'move 1')
    answers(page, 'switch 2')
    page.play('move 2', 'move 1')
    expect(page.game.lastOps().at(-1)).toBe('partEnd')
    stands(page)
    expect(page.said.at(-1)).toBe(PICK_WAITS)
    answers(page, 'switch 2')
    expect(page.game.lastOps().at(-1)).toBe('choose')
    expect(page.said.at(-1)).toBe(EMERALD.playing)
  })

  it.each([
    {
      name: 'one KO',
      moves: ['Psychic'],
      down: 1,
      mine: 'move 1 1, move 3',
      theirs: 'switch 3, pass',
    },
    {
      name: 'two KOs',
      moves: ['Dazzling Gleam'],
      down: 2,
      mine: 'move 1, move 3',
      theirs: 'switch 3, switch 4',
    },
  ])('hands a double the lines up to $name', ({ moves, down, mine, theirs }) => {
    const page = atDouble(
      doubleGame({
        p1: [
          mk('Mewtwo', moves),
          mk('Smeargle', ['Doodle', 'Tackle', 'Splash']),
          mk('Snorlax', ['Splash']),
          mk('Blissey', ['Splash']),
        ],
        p2: ['Gengar', 'Umbreon', 'Clefable', 'Chansey'].map((name, at) =>
          mk(name, ['Splash'], at < down ? 1 : 100),
        ),
      }),
    )
    page.play(mine, 'move 1, move 1')
    expect(page.game.lastOps().filter((op) => op === 'faint')).toHaveLength(down)
    expect(page.game.lastOps().at(-1)).toBe('partEnd')
    stands(page)
    expect(page.said.at(-1)).toBe(PICK_WAITS)
    answers(page, theirs)
    expect(page.game.lastOps().filter((op) => op === 'switchIn')).toHaveLength(down)
    expect(page.said.at(-1)).toBe(EMERALD.playing)
  })

  // Scene: Dazzling Gleam hits both foes, and the Gengar's Eject Button takes it out before
  // Smeargle and the foes move, so the turn stops in its middle.
  it('ends a part in the middle of a double’s turn after a spread move', () => {
    const [gengar, ...others] = ['Gengar', 'Umbreon', 'Clefable', 'Chansey'].map((name) =>
      mk(name, ['Splash']),
    )
    const page = atDouble(
      doubleGame({
        p1: [
          mk('Mewtwo', ['Dazzling Gleam']),
          mk('Smeargle', ['Splash']),
          mk('Snorlax', ['Splash']),
          mk('Blissey', ['Splash']),
        ],
        p2: [holding(gengar as PokemonSet, { item: 'Eject Button' }), ...others],
      }),
    )
    page.play('move 1, move 1', 'move 1, move 1')
    expect(page.battle.live.p1.request?.requestType).toBe('wait')
    expect(page.game.lastOps().at(-1)).toBe('partEnd')
    stands(page)
    expect(page.said.at(-1)).toBe(PICK_WAITS)
    answers(page, 'switch 3, pass')
    expect(page.game.lastOps()).toContain('switchIn')
    expect(page.game.lastOps().at(-1)).toBe('choose')
    expect(page.said.at(-1)).toBe(EMERALD.playing)
  })

  // Scene: Spikes lie on the foe's side. Its lead falls, and the Shedinja it sends in faints on
  // entry, so it picks again.
  it('ends a part at each of two waits in a row', () => {
    const page = atFirstMenu(
      new Gen9Game(
        {
          p1: alice(mk('Mewtwo', ['Psystrike', 'Spikes'])),
          p2: [mk('Gengar', ['Splash'], 1), mk('Shedinja', ['Splash']), mk('Snorlax', ['Splash'])],
        },
        'gen9ou',
      ),
    )
    page.play('move 2', 'move 1')
    page.play('move 1', 'move 1')
    stands(page)
    expect(page.said.at(-1)).toBe(PICK_WAITS)
    answers(page, 'switch 2')
    expect(page.game.lastOps()).toContain('faint')
    expect(page.game.lastOps().at(-1)).toBe('partEnd')
    // The game has played the first part, not the second.
    page.live.tick()
    expect(page.said.at(-1)).toBe(EMERALD.playing)
    stands(page)
    expect(page.said.at(-1)).toBe(PICK_WAITS)
    answers(page, 'switch 3')
    expect(page.game.lastOps().at(-1)).toBe('choose')
    expect(page.said.at(-1)).toBe(EMERALD.playing)
  })
})

describe('what else reaches the page during a wait', () => {
  const ko = () => {
    const page = held(SCENES[0] as Scene)
    stands(page)
    return page
  }

  it('ends the battle at a forfeit', () => {
    const page = ko()
    page.live.receive(ROOM, '|-message|Bob forfeited.\n|\n|win|Alice')
    expect(page.game.lastOps().at(-1)).toBe('end')
    expect(page.said.at(-1)).toBe(EMERALD.playing)
    page.game.plays()
    page.live.tick()
    expect(page.said.at(-1)).toBe(EMERALD.ended)
  })

  it('adds nothing at a rejoin, or at the request sent again', () => {
    const page = ko()
    const asked = [...page.game.asked]
    page.live.rejoin(ROOM, { ...page.battle.live.p1 })
    const request = page.battle.messages.p1.at(-1) ?? ''
    page.live.receive(ROOM, request.replace(`"rqid":${page.rqid()}`, '"rqid":99'))
    page.live.tick()
    expect(page.game.asked).toEqual(asked)
    expect(page.said.at(-1)).toBe(PICK_WAITS)
  })

  // Scene: the player's pick in the game is the KO.
  it('takes the place of the line that says the pick went out', () => {
    const page = atFirstMenu(
      new Gen9Game({ p1: alice(), p2: (SCENES[0] as Scene).theirs }, 'gen9ou'),
    )
    page.picks('move', 0)
    page.live.answered(1)
    page.play('move 1', 'move 1')
    stands(page)
    expect(page.said.at(-1)).toBe(PICK_WAITS)
    page.live.answered(1)
    expect(page.said.at(-1)).toBe(PICK_WAITS)
  })

  // Scene: the player picked on Showdown's buttons, so the game's menu is still open, with its line
  // about the fifth move.
  it('closes the open menu and says the wait, not that menu’s line', () => {
    const five = ['Psystrike', 'Splash', 'Protect', 'Recover', 'Amnesia']
    const page = atFirstMenu(
      new Gen9Game({ p1: [mk('Mewtwo', five)], p2: (SCENES[0] as Scene).theirs }, 'gen9customgame'),
    )
    expect(page.said.at(-1)).toBe(moreMovesLine('Mewtwo', 4, 5))
    page.play('move 1', 'move 1')
    page.live.tick()
    expect(page.game.asked).toEqual(['start', 'close 1', 'append'])
    expect(page.game.lastOps().at(-1)).toBe('partEnd')
    page.game.plays()
    page.live.tick()
    expect(page.said.at(-1)).toBe(PICK_WAITS)
  })
})
