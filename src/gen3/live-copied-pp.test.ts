// The PP of moves that a Pokémon of the player's copied by Transform or Imposter (#271): they are the
// copy's while it stays, five of each, and its own moves keep theirs.
import type { PokemonSet } from '@pkmn/sim'
import { expect, it } from 'vitest'

import { beginLive, type LiveStream, nextPart } from './live'
import { LiveScripts } from './live-script'
import { Gen9Game, setOf } from './live-sim-testing'
import { moveOf } from './tables/lookup'

/** What the game holds after each of `turns`, the player's `near` against one foe. */
function played(
  near: PokemonSet[],
  foe: PokemonSet,
  turns: readonly (readonly [string, string])[],
) {
  const game = new Gen9Game({ p1: near, p2: [foe] })
  game.choose('team 12', 'team 1')
  const scripts = new LiveScripts()
  let stream: LiveStream | undefined
  const follow = (): void => {
    const { request } = game.live.p1
    const script = scripts.at(game.live.p1)
    if (request === undefined || script === undefined) throw new Error('no request is open')
    if (stream !== undefined) stream = nextPart(stream, script, request)?.stream ?? stream
    else if (request.requestType === 'move') stream = beginLive(script, request).stream
  }
  follow()
  for (const [p1, p2] of turns) {
    game.choose(p1, p2)
    follow()
  }
  if (stream === undefined) throw new Error('the battle did not begin')
  return stream.whole
}

const DITTO: PokemonSet = { ...setOf('Ditto', ['Transform']), ability: 'Imposter' }
const BENCH = setOf('Pikachu', ['Splash'])

// The first turn of the move locks the copy into it, and the locked turn's request shows no PP.
it.each([
  ['Venusaur', 'Petal Dance'],
  ['Dragonite', 'Fly'],
])('shows what a copy of %s spent of %s while it is locked into it', (name, move) => {
  const whole = played([DITTO, BENCH], setOf(name, [move, 'Splash']), [['move 1', 'move 2']])
  const last = whole.at(-1)

  expect(last?.op === 'choose' && last.moves[0]).toEqual({
    move: moveOf(move).number,
    pp: 4,
    maxPp: 5,
  })
})

// Scene: Mew uses its Surf, becomes Blastoise, whose Surf has five PP, and goes to the bench.
it('gives a member on the bench the PP of its own move, not those of the copy', () => {
  const mew = setOf('Mew', ['Transform', 'Surf'])
  const whole = played([mew, BENCH], setOf('Blastoise', ['Surf', 'Splash']), [
    ['move 2', 'move 2'],
    ['move 1', 'move 2'],
    ['move 1', 'move 2'],
    ['switch 2', 'move 2'],
  ])
  const record = whole.findLast((one) => one.op === 'set' && one.slot === 0)

  expect(record?.op === 'set' && record.moves.slice(0, 2)).toEqual([
    { move: moveOf('Transform').number, pp: 15, maxPp: 16 },
    { move: moveOf('Surf').number, pp: 23, maxPp: 24 },
  ])
})
