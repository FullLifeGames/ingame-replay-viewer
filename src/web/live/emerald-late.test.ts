// Emerald comes to a battle past turn 1 (#260): after a reload of the Showdown tab, or with a game
// file that came turns later. The battles run in @pkmn/sim, and the game is a stand-in.
import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { Gen9Game, setOf } from '../../gen3/live-sim-testing'
import { HELD_LINE, OWN_LINE, PICK_WAITS } from '../practice/live-said'
import { emeraldPage, ROOM, teams } from './emerald-testing'
import { EMERALD } from './emerald-words'
import { firstKept } from './first-kept'

/** A tab's store. */
function tabStore() {
  const held = new Map<string, string>()
  return firstKept(() => ({
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, value) => void held.set(key, value),
    removeItem: (key) => void held.delete(key),
  }))
}

type Turn = readonly [mine: string, theirs?: string]
const LEAD: Turn = ['team 123', 'team 1']
const PASS: Turn = ['move 2', 'move 1']

/** A battle after `turns`, and what the tab kept of it. */
function played(turns: readonly Turn[], sets = teams(), format = 'gen9ou') {
  const kept = tabStore()
  const battle = new Gen9Game(sets, format)
  const before = emeraldPage(battle, undefined, { kept })
  before.feed()
  for (const [mine, theirs] of turns) before.play(mine, theirs)
  return { battle, kept, before }
}

/** The page after a reload of the tab, which sends the battle as it is now. */
function reloaded({ battle, kept }: Pick<ReturnType<typeof played>, 'battle' | 'kept'>) {
  const page = emeraldPage(battle, undefined, { kept })
  page.live.rejoin(ROOM, battle.live.p1)
  // What came so far is no news to it.
  let fed = battle.messages.p1.length
  const news = () => {
    for (const text of battle.messages.p1.slice(fed)) page.live.receive(ROOM, text)
    fed = battle.messages.p1.length
  }
  const turn = (mine: string, theirs?: string) => {
    battle.choose(mine, theirs)
    news()
  }
  return { ...page, turn, news }
}

const opsAfter = ({ parts }: ReturnType<typeof emeraldPage>['game'], opening: number) =>
  parts[0]?.slice(opening).map(({ op }) => op)

const CATCHING = 'You picked on Showdown. Emerald is catching up.'

describe('a reload of the Showdown tab in turn 3 (#260)', () => {
  const inTurn3 = () => reloaded(played([LEAD, PASS, PASS]))

  it('starts the game at that turn, which it goes to out of sight', () => {
    const { live, game, said } = inTurn3()
    live.picked(game.channel)
    expect(game.asked).toEqual(['start'])
    expect(game.parts[0]?.[game.opening()]).toEqual({ op: 'turn', number: 3 })
    expect(opsAfter(game, game.opening())?.at(-1)).toBe('choose')
    expect(live.progress()).toEqual({ phase: 'playing', going: 3 })
    live.tick()
    expect(said.at(-1)).toBe(EMERALD.catchingUp)
  })

  it('opens the turn’s menu there, and takes the pick', () => {
    const { live, game, opens, picks, chosen, rqid, said } = inTurn3()
    live.picked(game.channel)
    live.tick()
    game.arrives()
    live.tick()
    expect(live.progress()).toEqual({ phase: 'playing' })
    expect(said.at(-1)).toBe(EMERALD.playing)
    opens(1)
    expect(live.progress()).toMatchObject({ phase: 'menu', menu: 1 })
    picks('move', 1)
    expect(chosen).toEqual([{ press: 1, choice: `move 2|${rqid()}` }])
  })

  it('plays a turn that comes on the way in sight, and closes the menu it left behind', () => {
    const { live, game, turn, opens, said } = inTurn3()
    live.picked(game.channel)
    turn(...(PASS as [string, string]))
    expect(game.asked).toEqual(['start', 'append'])
    expect(game.parts[1]?.some((one) => one.op === 'turn' && one.number === 4)).toBe(true)
    expect(live.progress()).toEqual({ phase: 'playing', going: 3 })
    expect(said.at(-1)).toBe(EMERALD.catchingUp)
    game.arrives()
    opens(1)
    expect(game.asked.at(-1)).toBe('close 1')
    opens(2)
    expect(live.progress()).toMatchObject({ phase: 'menu', menu: 2 })
  })

  it('goes to the turn that the battle reached before the game was built', () => {
    const { live, game, turn, opens } = inTurn3()
    turn(...(PASS as [string, string]))
    live.picked(game.channel)
    expect(game.asked).toEqual(['start'])
    expect(live.progress()).toEqual({ phase: 'playing', going: 4 })
    game.arrives()
    opens(1)
    expect(live.progress()).toMatchObject({ phase: 'menu', menu: 1 })
  })

  it('plays the end of a battle that ends on the way', () => {
    const ending = played([LEAD, PASS], {
      p1: [setOf('Mewtwo', ['Psystrike', 'Splash']), setOf('Snorlax', ['Splash'])],
      p2: [setOf('Gengar', ['Splash'], 1)],
    })
    const { live, game, turn } = reloaded(ending)
    live.picked(game.channel)
    turn('move 1', 'move 1')
    expect(game.lastOps().at(-1)).toBe('end')
    expect(live.progress()).toEqual({ phase: 'playing', going: 2 })
    expect(ending.kept.read(ROOM)).toEqual({})
  })

  it('goes to the last turn of a battle that ended before the game was built', () => {
    const { live, game, turn } = reloaded(
      played([LEAD, PASS], {
        p1: [setOf('Mewtwo', ['Psystrike', 'Splash']), setOf('Snorlax', ['Splash'])],
        p2: [setOf('Gengar', ['Splash'], 1)],
      }),
    )
    turn('move 1', 'move 1')
    live.picked(game.channel)
    expect(game.asked).toEqual(['start'])
    expect(game.parts[0]?.[game.opening()]).toEqual({ op: 'turn', number: 2 })
    expect(game.lastOps().at(-1)).toBe('end')
  })

  it.each(['the game file came', 'before the game file'])(
    'says at once that the battle is over, also on the way, when it ended after %s',
    (when) => {
      const { live, game, turn, said, rqid } = reloaded(
        played([LEAD, PASS], {
          p1: [setOf('Mewtwo', ['Psystrike', 'Splash']), setOf('Snorlax', ['Splash'])],
          p2: [setOf('Gengar', ['Splash'], 1)],
        }),
      )
      const asked = Number(rqid())
      if (when === 'the game file came') {
        live.picked(game.channel)
        live.own(asked)
        expect(said.at(-1)).toBe(CATCHING)
      }
      turn('move 1', 'move 1')
      if (when !== 'the game file came') live.picked(game.channel)
      live.tick()
      expect(live.progress()).toEqual({ phase: 'playing', going: 2 })
      expect(said.at(-1)).toBe(EMERALD.ended)
      // No line of a pick comes back over the end.
      live.own(asked)
      live.undone(asked)
      live.own(undefined)
      live.undone(undefined)
      expect(said.at(-1)).toBe(EMERALD.ended)
      game.arrives()
      live.tick()
      expect(said.at(-1)).toBe(EMERALD.ended)
    },
  )

  // On the way the game has no menu, so no pick there replaces the one on Showdown.
  it('says that a pick on Showdown stands, in the words of its place', () => {
    const { live, game, rqid, said } = inTurn3()
    live.picked(game.channel)
    live.tick()
    live.own(Number(rqid()))
    expect(said.at(-1)).toBe(CATCHING)
    live.own(undefined)
    expect(said.at(-1)).toBe(EMERALD.catchingUp)
    live.own(Number(rqid()))
    game.arrives()
    live.tick()
    expect(said.at(-1)).toBe(OWN_LINE)
    // The server alone tells of it, so it may have been made here.
    live.own(Number(rqid()), 'unknown')
    expect(said.at(-1)).toBe(HELD_LINE)
  })
})

describe('where a late page stands (#260)', () => {
  // Scene: Mewtwo fainted, so the request asks for the Pokémon to send in.
  it('opens the list of a switch that the battle asks for', () => {
    const sets = {
      p1: [setOf('Mewtwo', ['Splash'], 1), setOf('Snorlax', ['Splash'])],
      p2: [setOf('Gengar', ['Shadow Ball', 'Splash'])],
    }
    const pass: Turn = ['move 1', 'move 2']
    const { live, game, opens, picks, chosen, rqid, said } = reloaded(
      played([['team 12', 'team 1'], pass, ['move 1', 'move 1']], sets),
    )
    live.picked(game.channel)
    expect(live.progress()).toEqual({ phase: 'playing', going: 2 })
    expect(opsAfter(game, game.opening())).toContain('faint')
    game.arrives()
    opens(1)
    expect(said.at(-1)).toBe('Pick your next Pokémon in the game.')
    picks('switch', 1)
    expect(chosen).toEqual([{ press: 1, choice: `switch 2|${rqid()}` }])
  })

  // Scene: the same faint in turn 1: there is no turn to go to.
  it('plays a battle that is late in turn 1 from its intro, in sight', () => {
    const sets = {
      p1: [setOf('Mewtwo', ['Splash'], 1), setOf('Snorlax', ['Splash'])],
      p2: [setOf('Gengar', ['Shadow Ball'])],
    }
    const { live, game } = reloaded(
      played(
        [
          ['team 12', 'team 1'],
          ['move 1', 'move 1'],
        ],
        sets,
      ),
    )
    live.picked(game.channel)
    expect(game.opening()).toBe(0)
    expect(game.parts[0]?.filter(({ op }) => op === 'choose')).toHaveLength(1)
    expect(live.progress()).toEqual({ phase: 'playing' })
  })

  /** A page that reloaded while the foe picks the Pokémon to send in, after `turns` that end in
   * the KO of its Mewtwo. */
  const foeDecides = (turns: readonly Turn[]) =>
    reloaded(
      played([['team 1', 'team 12'], ...turns], {
        p1: [setOf('Gengar', ['Shadow Ball', 'Splash'])],
        p2: [setOf('Mewtwo', ['Splash'], 1), setOf('Snorlax', ['Splash'])],
      }),
    )

  it('goes to the held KO of a later turn, and on from there', () => {
    const { live, game, turn, news, battle, said } = foeDecides([PASS, ['move 1', 'move 1']])
    expect(said.at(-1)).toBe(EMERALD.noDump)
    live.picked(game.channel)
    expect(game.asked).toEqual(['start'])
    expect(game.parts[0]?.[game.opening()]).toEqual({ op: 'turn', number: 2 })
    expect(opsAfter(game, game.opening())).toContain('faint')
    expect(game.lastOps().at(-1)).toBe('partEnd')
    expect(live.progress()).toEqual({ phase: 'playing', going: 2 })
    live.tick()
    expect(said.at(-1)).toBe(EMERALD.catchingUpWaits)
    game.arrives()
    live.tick()
    // The turn's last lines play in sight.
    expect(said.at(-1)).toBe(EMERALD.playing)
    game.plays()
    live.tick()
    expect(said.at(-1)).toBe(PICK_WAITS)
    battle.offer('p2', 'switch 2')
    news()
    expect(game.asked).toEqual(['start', 'append'])
    expect(said.at(-1)).toBe(EMERALD.playing)
    turn('move 2', 'move 1')
    expect(game.asked).toEqual(['start', 'append', 'append'])
  })

  it.each(['the game file came', 'before the game file'])(
    'plays turn 1 up to its held KO in sight, when the reload came as %s',
    (when) => {
      const { live, game, said } = foeDecides([['move 1', 'move 1']])
      if (when !== 'the game file came') expect(said.at(-1)).toBe(EMERALD.noDump)
      live.picked(game.channel)
      expect(game.opening()).toBe(0)
      expect(game.lastOps().at(-1)).toBe('partEnd')
      expect(live.progress()).toEqual({ phase: 'playing' })
      game.plays()
      live.tick()
      expect(said.at(-1)).toBe(PICK_WAITS)
    },
  )

  it.each([
    ['at Team Preview', []],
    ['at turn 1', [LEAD]],
  ] as const)('starts as ever after a reload %s', (_, turns) => {
    const { live, game, turn, news } = reloaded(played(turns))
    const along = played([])
    along.before.live.picked(along.before.game.channel)
    live.picked(game.channel)
    news()
    if (turns.length === 0) turn(...(LEAD as [string, string]))
    along.before.play(...LEAD)
    expect(game.asked).toEqual(['start'])
    expect(game.opening()).toBe(0)
    expect(game.parts).toEqual(along.before.game.parts)
  })
})

/** Two members of one name, both out: the log cannot tell them apart. */
const ALIKE: PokemonSet[] = [
  setOf('Mewtwo', ['Splash']),
  setOf('Snorlax', ['Splash']),
  setOf('Snorlax', ['Splash']),
]

describe('a battle whose first request nobody can tell (#260)', () => {
  it('stops by the reason, and starts nothing', () => {
    const { battle } = played(
      [
        ['team 123', 'team 1'],
        ['switch 2', 'move 1'],
      ],
      { ...teams(), p1: ALIKE },
      'gen9customgame',
    )
    const { live, game, said } = reloaded({ battle, kept: tabStore() })
    live.picked(game.channel)
    expect(game.asked).toEqual([])
    expect(live.progress().phase).toBe('stopped')
    expect(said.at(-1)).toBe(
      'Emerald cannot catch up with this battle, because you have two Pokémon named Snorlax. Go on in your Showdown tab.',
    )
  })

  // The battle's kind counts first: no request of the log could mend it.
  it('refuses a battle that Emerald does not play by that', () => {
    const { battle } = played(
      [
        ['team 123', 'team 1'],
        ['switch 2', 'move 1'],
      ],
      { ...teams(), p1: ALIKE },
      'gen8customgame',
    )
    expect(reloaded({ battle, kept: tabStore() }).said.at(-1)).toContain('another Gen 8 format')
  })
})
