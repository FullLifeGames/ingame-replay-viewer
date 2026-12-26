// The item that each Pokémon of the player's held at the battle's first request, read from the lines
// of a later turn (#260), scene by scene in battles of @pkmn/sim: what the page would have had at
// turn 1, or a give-up by name where no line says that an item left.
import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { Gen9Game, setOf } from '../gen3/live-sim-testing'
import { firstBattle } from './first-request'
import { FirstUnknownError } from './first-unknown'

const holds = (name: string, item: string, moves: string[], rest: Partial<PokemonSet> = {}) => ({
  ...setOf(name, moves),
  item,
  ...rest,
})
const PAL = holds('Snorlax', '', ['Splash', 'Tackle'])

interface Scene {
  readonly own: PokemonSet
  readonly foe: PokemonSet
  /** Both players' choices, turn by turn. */
  readonly turns: readonly (readonly [string, string])[]
  readonly format?: string
}

/** The item of the player's lead at the first request and as the log gives it back, or why not. */
function items({ own, foe, turns, format = 'gen5customgame' }: Scene, edit = (log: string) => log) {
  const game = new Gen9Game({ p1: [own, PAL], p2: [foe, PAL] }, format)
  game.choose('team 12', 'team 12')
  const of = ({ request }: typeof game.live.p1) =>
    request?.side?.pokemon.find(({ name }) => name === own.name)?.item
  const first = of(game.live.p1)
  for (const [p1, p2] of turns) game.choose(p1, p2)
  const now = { ...game.live.p1, log: edit(game.live.p1.log) }
  try {
    return { log: now.log, first, back: of(firstBattle(now)) }
  } catch (error) {
    if (!(error instanceof FirstUnknownError)) throw error
    return { log: now.log, first, back: `${error.why}: ${error.who}` }
  }
}

const ONE = [['move 1', 'move 1']] as const
const NO_DEBUG = (log: string) =>
  log
    .split('\n')
    .filter((line) => !line.startsWith('|debug|'))
    .join('\n')

describe('a swap of two items', () => {
  const SWAPS: readonly (Scene & { name: string; line: RegExp })[] = [
    {
      name: 'ours for an Air Balloon, which shows itself as it arrives',
      own: holds('Alakazam', 'Choice Scarf', ['Trick']),
      foe: holds('Skarmory', 'Air Balloon', ['Splash']),
      turns: ONE,
      line: /-item\|p1a: Alakazam\|Air Balloon\n/,
    },
    {
      name: 'our Air Balloon for theirs',
      own: holds('Alakazam', 'Air Balloon', ['Trick']),
      foe: holds('Skarmory', 'Leftovers', ['Splash']),
      turns: ONE,
      line: /-item\|p2a: Skarmory\|Air Balloon\n/,
    },
    {
      name: 'an Air Balloon that the foe tricks onto us',
      own: holds('Alakazam', 'Leftovers', ['Splash']),
      foe: holds('Skarmory', 'Air Balloon', ['Switcheroo']),
      turns: ONE,
      line: /-item\|p1a: Alakazam\|Air Balloon\n/,
    },
    {
      name: 'a White Herb that is used up as it arrives',
      own: holds('Alakazam', 'Leftovers', ['Splash', 'Close Combat']),
      foe: holds('Skarmory', 'White Herb', ['Splash', 'Trick']),
      turns: [
        ['move 2', 'move 1'],
        ['move 1', 'move 2'],
      ],
      line: /-enditem\|p1a: Alakazam\|White Herb\n/,
    },
    {
      name: 'a choice item, with a line of the server’s between the halves',
      own: holds('Alakazam', 'Choice Band', ['Trick']),
      foe: holds('Skarmory', 'Choice Scarf', ['Splash']),
      turns: ONE,
      line: /-item\|p1a: Alakazam\|Choice Scarf\|/,
    },
    {
      name: 'nothing for theirs',
      own: holds('Alakazam', '', ['Trick']),
      foe: holds('Skarmory', 'Air Balloon', ['Splash']),
      turns: ONE,
      line: /-enditem\|p2a: Skarmory\|Air Balloon\|\[silent\]/,
    },
    {
      name: 'ours for nothing',
      own: holds('Alakazam', 'Air Balloon', ['Trick']),
      foe: holds('Skarmory', '', ['Splash']),
      turns: ONE,
      line: /-enditem\|p1a: Alakazam\|Air Balloon\|\[silent\]/,
    },
  ]

  it.each(SWAPS)('gives $name', ({ line, ...scene }) => {
    const { log, first, back } = items(scene)
    expect(log).toMatch(line)
    expect(back).toBe(first)
    expect(items(scene, NO_DEBUG).back).toBe(first)
  })

  it('reads past a debug line of the server between its halves', () => {
    const scene = {
      own: holds('Alakazam', 'Choice Band', ['Trick']),
      foe: holds('Skarmory', 'Choice Scarf', ['Splash']),
      turns: ONE,
    }
    const doctored = (log: string) =>
      NO_DEBUG(log).replaceAll('\n|-item|', '\n|debug|removing choicelock\n|-item|')
    expect(items(scene, doctored).back).toBe('choiceband')
  })

  it('gives up where a half is missing', () => {
    const scene = {
      own: holds('Alakazam', 'Choice Band', ['Trick']),
      foe: holds('Skarmory', 'Choice Scarf', ['Splash']),
      turns: ONE,
    }
    const half = (log: string) => log.replace(/\n\|-item\|p1a: Alakazam.*/, '')
    expect(items(scene, half).back).toBe('item: Alakazam')
  })
})

describe('an item that comes from another', () => {
  it('is not what the Pokémon held before, though it shows itself first', () => {
    const scene = {
      own: holds('Weavile', '', ['Thief']),
      foe: holds('Skarmory', 'Air Balloon', ['Splash']),
      turns: ONE,
    }
    // Its own Air Balloon would pop at the hit; Bestow hands over a whole one.
    const given = {
      own: holds('Weavile', '', ['Splash']),
      foe: holds('Skarmory', 'Air Balloon', ['Bestow']),
      turns: ONE,
    }
    expect(items(scene).back).toBe('')
    const { log, back } = items(given)
    expect(log).toMatch(/-item\|p1a: Weavile\|Air Balloon\n[^]*\[from\] move: Bestow/)
    expect(back).toBe('')
  })

  it('leaves it open where it was used up as it came', () => {
    const { log, back } = items({
      own: holds('Alakazam', '', ['Splash', 'Close Combat']),
      foe: holds('Skarmory', 'White Herb', ['Splash', 'Bestow']),
      turns: [
        ['move 2', 'move 1'],
        ['move 1', 'move 2'],
      ],
    })
    expect(log).toMatch(/-enditem\|p1a: Alakazam\|White Herb\n[^]*\[from\] move: Bestow/)
    expect(back).toBe('item: Alakazam')
  })

  it('keeps an own item that was used up and came back later', () => {
    const { log, first, back } = items({
      own: holds('Alakazam', 'White Herb', ['Close Combat', 'Recycle']),
      foe: holds('Skarmory', '', ['Splash']),
      turns: [
        ['move 1', 'move 1'],
        ['move 2', 'move 1'],
      ],
    })
    expect(log).toContain('[from] move: Recycle')
    expect(back).toBe(first)
  })
})

/** `log` with no Team Preview, whose lines mark who holds an item. */
const unmarked = (log: string) => log.replace(/^\|poke\|.*\n/gm, '')

describe('an item that leaves with no line of its own', () => {
  const gift: Scene = {
    own: holds('Mew', 'Sitrus Berry', ['Natural Gift', 'Recycle']),
    foe: holds('Skarmory', '', ['Splash']),
    turns: ONE,
  }

  it('gives up on one that Natural Gift used up', () => {
    expect(items(gift).back).toBe('item: Mew')
    expect(items(gift, unmarked).back).toBe('item: Mew')
    const back = { ...gift, turns: [...ONE, ['move 2', 'move 1'] as const] }
    expect(items(back).back).toBe('item: Mew')
    expect(items(back, unmarked).back).toBe('item: Mew')
  })

  // Scene: the berry is gone, and the hit after it brings the foe's Sticky Barb: it holds an item at
  // the start and now, and no line tells one from the other.
  it('gives up where a Sticky Barb came after Natural Gift', () => {
    const { log, back } = items({
      own: holds('Mew', 'Sitrus Berry', ['Natural Gift', 'Tackle']),
      foe: holds('Skarmory', 'Sticky Barb', ['Splash']),
      turns: [...ONE, ['move 2', 'move 1']],
    })
    expect(log).toMatch(/-damage\|p1a: Mew\|.*item: Sticky Barb/)
    expect(back).toBe('item: Mew')
  })

  it('gives up on a Sticky Barb that a contact took to the foe', () => {
    const scene = {
      own: holds('Mew', 'Sticky Barb', ['Splash']),
      foe: holds('Skarmory', '', ['Tackle']),
      turns: ONE,
    }
    expect(items(scene).back).toBe('item: Mew')
    expect(items(scene, unmarked).back).toBe('item: Mew')
  })

  it('gives up on one that a contact brought', () => {
    const scene = {
      own: holds('Mew', '', ['Tackle']),
      foe: holds('Skarmory', 'Sticky Barb', ['Splash']),
      turns: ONE,
    }
    expect(items(scene).back).toBe('item: Mew')
    expect(items(scene, unmarked).back).toBe('item: Mew')
  })

  it('takes a Pokémon with none where Team Preview says so, or where nothing touched it', () => {
    const scene = {
      own: holds('Mew', '', ['Splash']),
      foe: holds('Skarmory', 'Leftovers', ['Tackle', 'Splash']),
      turns: ONE,
    }
    expect(items(scene).back).toBe('')
    const { back } = items({ ...scene, turns: [['move 1', 'move 2']] }, unmarked)
    expect(back).toBe('')
  })

  // Scene: a double of a later generation; the ally's berry is eaten, and Symbiosis hands its own on.
  it('reads the item that Symbiosis gave away from its own line', () => {
    const own = holds('Florges', 'Leftovers', ['Splash'], { ability: 'Symbiosis' })
    const ally = holds('Mew', 'Normal Gem', ['Tackle'])
    const foes = [holds('Skarmory', '', ['Splash']), PAL]
    const game = new Gen9Game({ p1: [own, ally], p2: foes }, 'gen6doublescustomgame')
    game.choose('team 12', 'team 12')
    const held = ({ request }: typeof game.live.p1) => request?.side?.pokemon.map((mon) => mon.item)
    const first = held(game.live.p1)
    game.choose('move 1, move 1 1', 'move 1, move 1')
    expect(game.live.p1.log).toContain('ability: Symbiosis')
    expect(held(game.live.p1)).toEqual(['', 'leftovers'])
    expect(held(firstBattle(game.live.p1))).toEqual(first)
  })
})
