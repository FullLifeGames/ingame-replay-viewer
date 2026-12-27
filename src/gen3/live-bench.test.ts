import type { Protocol } from '@pkmn/protocol'
import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { beginLive, type LivePart, nextPart } from './live'
import { benchRecords } from './live-bench'
import { LiveScripts } from './live-script'
import { Gen9Game, setOf } from './live-sim-testing'
import type { Instruction, Stream } from './stream/instructions'

/** A battle as the page follows it: each look takes the request into the stream. */
function follow(game: Gen9Game) {
  const scripts = new LiveScripts()
  let last: LivePart | undefined
  /** The next part's own HP and status instructions of the near side, ahead of its CHOOSE. */
  const look = (): readonly Instruction[] => {
    const { p1 } = game.live
    const script = scripts.at(p1)
    if (script === undefined) throw new Error('no script yet')
    const had = last?.stream.whole.length ?? 0
    const part =
      last === undefined
        ? beginLive(script, p1.request as Protocol.MoveRequest)
        : nextPart(last.stream, script, p1.request)
    if (part === undefined) return []
    last = part
    const { held, whole } = part.stream
    return whole
      .slice(had)
      .filter((one) => (one.op === 'maxHp' || one.op === 'status') && !held.includes(one))
  }
  const ended = () => last?.stream.ended
  return { look, ended, ops: () => last?.stream.whole.map(({ op }) => op) ?? [] }
}

const able = (name: string, moves: string[], ability: string): PokemonSet => ({
  ...setOf(name, moves),
  ability,
})

// Scene: Slowbro, with Regenerator, takes Mewtwo's Seismic Toss twice and leaves 131 of 331 HP on
// the field. Showdown heals a third as it goes and writes no line.
const hurt = () => {
  const moves = ['Splash', 'U-turn', 'Memento']
  const game = new Gen9Game({
    p1: [able('Slowbro', moves, 'Regenerator'), setOf('Mew', moves)],
    p2: [setOf('Mewtwo', ['Splash', 'Seismic Toss'])],
  })
  game.choose('team 12', 'team 1')
  const page = follow(game)
  const turn = (near: string, far?: string) => {
    game.choose(near, far)
    return page.look()
  }
  page.look()
  turn('move 1', 'move 2')
  turn('move 1', 'move 2')
  return { game, page, turn }
}

const HEALED = { op: 'maxHp', side: 'near', slot: 0, maxHp: 331, hp: 241 }

describe('a heal on the bench with no line in the log (#261)', () => {
  it('writes the request’s HP before the CHOOSE, once', () => {
    const { page, turn } = hurt()

    expect(turn('switch 2', 'move 1')).toEqual([HEALED])
    expect(page.ops().slice(-2)).toContain('choose')
    expect(page.ops().lastIndexOf('maxHp')).toBeLessThan(page.ops().lastIndexOf('choose'))
    expect(turn('move 1', 'move 1')).toEqual([])
  })

  it('is not in the request of a U-turn itself, and is in the next one', () => {
    const { game, page } = hurt()

    game.choose('move 2', 'move 1')
    expect(game.live.p1.request?.requestType).toBe('switch')
    expect(page.look()).toEqual([])
    game.choose('switch 2')
    expect(page.look()).toEqual([HEALED])
  })

  it('writes nothing in the part that ends the battle', () => {
    const { page, turn } = hurt()

    turn('switch 2', 'move 1')
    // Mew's Memento, Slowbro in its place, and Slowbro's: the battle is lost.
    turn('move 3', 'move 1')
    turn('switch 2')
    expect(turn('move 3', 'move 1')).toEqual([])
    expect(page.ended()).toBe(true)
  })

  // A double that switches its two poisoned Pokémon at once: Altaria's Natural Cure heals it, and
  // the log says so in a message with no Pokémon in it.
  it('clears the status of the healed slot alone', () => {
    const splash = ['Splash']
    const game = new Gen9Game(
      {
        p1: [
          able('Altaria', splash, 'Natural Cure'),
          able('Swablu', splash, 'Cloud Nine'),
          setOf('Mew', splash),
          setOf('Mewtwo', splash),
        ],
        p2: [setOf('Gengar', ['Toxic', 'Splash']), setOf('Venusaur', ['Toxic', 'Splash'])],
      },
      'gen9doublescustomgame',
      '3,2,3,4',
    )
    game.choose('team 1234', 'team 12')
    const page = follow(game)
    page.look()
    game.choose('move 1, move 1', 'move 1 1, move 1 2')
    page.look()
    game.choose('switch 3, switch 4', 'move 2, move 2')

    expect(page.look()).toEqual([{ op: 'status', side: 'near', slot: 0, status: 'none' }])
  })
})

describe('which members of a request are corrected', () => {
  const mon = (condition: string, more: object) => {
    const [hp = 0, maxhp = 0] = condition.split(' ')[0]?.split('/').map(Number) ?? []
    return { condition, hp, maxhp, active: false, fainted: false, ...more }
  }
  const tables = { parties: { near: [{ species: 1, maxHp: 100 }], far: [] } }
  const records = (condition: string, more: object = {}) =>
    benchRecords(
      tables as unknown as Pick<Stream, 'parties'>,
      [],
      { side: { pokemon: [mon(condition, more)] } } as unknown as Protocol.Request,
      [0],
    )

  it('writes nothing while all is equal', () => {
    expect(records('100/100')).toEqual([])
  })

  it('leaves out the Pokémon on the field and a fainted one', () => {
    expect(records('40/100 par', { active: true })).toEqual([])
    expect(records('0 fnt', { fainted: true })).toEqual([])
    expect(records('40/100 par').map(({ op }) => op)).toEqual(['maxHp', 'status'])
  })
})
