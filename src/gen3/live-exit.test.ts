// Emergency Exit in a live battle (#240): the player's own exit ends a part of the stream at the
// party menu, so the silent withdraw comes in a later part; the foe's exit ends a part while the foe
// chooses (#265), and the withdraw comes after. Neither may change what the game played.
import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../script/build'
import { beginLive, type LivePart, type LiveStream, nextPart } from './live'
import { Gen9Game, setOf } from './live-sim-testing'
import { decodeStream } from './stream/decode'

const golisopod = () => ({ ...setOf('Golisopod', ['Splash']), ability: 'Emergency Exit' })
const hitter = () => setOf('Mewtwo', ['Seismic Toss', 'Splash'])
const holder = () => [golisopod(), setOf('Snorlax', ['Splash'])]
const other = () => [hitter(), setOf('Gengar', ['Splash'])]

const scriptOf = (game: Gen9Game) => buildBattleScript(game.live.p1.log, 'p1')
const request = (game: Gen9Game) => game.live.p1.request
const added = (before: LiveStream, next: LivePart | undefined) =>
  decodeStream(next?.stream.bytes ?? new Uint8Array()).instructions.slice(before.whole.length)
const textsOf = (ops: ReturnType<typeof added>) =>
  ops.flatMap((op) => (op.op === 'print' ? [op.text.replaceAll(' ', ' ')] : []))

/** The stream up to the turn whose hit sends the holder out: its two moves are `p1` and `p2`. */
function toTheExit(teams: Record<'p1' | 'p2', ReturnType<typeof holder>>, p1: string, p2: string) {
  const game = new Gen9Game(teams)
  game.choose('team 12', 'team 12')
  const first = beginLive(scriptOf(game), request(game) as Protocol.MoveRequest).stream
  game.choose(p1, p2)
  const second = nextPart(first, scriptOf(game), request(game))
  game.choose(p1, p2)
  return { game, second: second?.stream ?? first }
}

describe('Emergency Exit in a live battle (#240)', { timeout: 30_000 }, () => {
  it("ends the part at the player's party menu, and withdraws without a word later", () => {
    const { game, second } = toTheExit({ p1: holder(), p2: other() }, 'move 1', 'move 1')
    const menu = nextPart(second, scriptOf(game), request(game))
    const ops = added(second, menu)
    expect(ops.filter(({ op }) => op === 'ability')).toHaveLength(2)
    expect(ops.at(-1)?.op).toBe('choose')
    expect(textsOf(ops).filter((text) => text.includes('Emergency'))).toEqual([])
    if (menu === undefined) throw new Error('no part for the party menu')
    game.choose('switch 2')
    const turn = nextPart(menu.stream, scriptOf(game), request(game))
    const later = added(menu.stream, turn)
    expect(later[0]?.op).toBe('withdraw')
    expect(textsOf(later).filter((text) => text.includes('come back!'))).toEqual([])
  })

  it('sends the foe out again in the part after its choice, with no line of a withdrawal', () => {
    const { game, second } = toTheExit({ p1: other(), p2: holder() }, 'move 1', 'move 1')
    const exit = nextPart(second, scriptOf(game), request(game))
    expect(added(second, exit).at(-1)?.op).toBe('partEnd')
    if (exit === undefined) throw new Error('no part while the foe picks')
    expect(game.offer('p2', 'switch 2')).toBe(true)
    const turn = nextPart(exit.stream, scriptOf(game), request(game))
    const ops = [...added(second, exit), ...added(exit.stream, turn)]
    expect(ops.filter(({ op }) => op === 'ability')).toHaveLength(2)
    expect(ops.map(({ op }) => op)).toContain('withdraw')
    expect(textsOf(ops).filter((text) => text.includes('withdrew'))).toEqual([])
  })
})
