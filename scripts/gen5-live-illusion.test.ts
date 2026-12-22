import { describe, expect, it } from 'vitest'

import { LiveGame } from '../src/gen5/backend/live-testing'
import { setOf } from '../src/gen5/backend/live-testing'
import { heldBySim, watchIllusion } from './gen5-live-illusion'

const ZOROARK = setOf('Zoroark', ['Splash'], { ability: 'Illusion' })
const HITTER = setOf('Tyranitar', ['Tackle', 'Splash'], { ability: 'Pressure' })
const LAST = setOf('Blissey', ['Splash'], { ability: 'Natural Cure' })

/** Showdown names a forme without a nickname by its base species. */
const FORME = setOf('Rotom-Wash', ['Splash'], { name: 'Rotom', ability: 'Levitate' })

/** Zoroark leads as the last member, Blissey by default; Tyranitar's Tackle ends the disguise. */
function played(last = LAST) {
  const game = new LiveGame({ p1: [ZOROARK, last], p2: [HITTER] })
  const seen = watchIllusion(game.battle)
  for (const player of ['p1', 'p2'] as const) game.battle.choose(player, 'team 12')
  game.battle.sendUpdates()
  game.battle.choose('p1', 'move 1')
  game.battle.choose('p2', 'move 1')
  game.battle.sendUpdates()
  const lines = game.live.p1.log.split('\n')
  const send = lines.findIndex((line) => line.startsWith('|switch|p1'))
  const end = lines.findIndex((line) => line.startsWith('|-end|p1'))
  return { log: game.live.p1.log, seen, send, end }
}

// Scene: the run counts a disguise the backend claims only where the simulator held it.
describe('the backend’s disguises held to the simulator’s Illusion', () => {
  it('counts the send-in and the end the simulator held', () => {
    const { log, seen, send, end } = played()
    expect(seen).toEqual({ sends: ['Blissey'], ends: 1 })
    const claim = { shown: [send], ended: [end], poses: new Map([[send, 'Blissey']]) }
    expect(heldBySim(log, claim, seen)).toEqual({ shown: true, ended: true })
  })

  it('counts a pose as a forme, which the ident names by its base species', () => {
    const { log, seen, send } = played(FORME)
    const claim = { shown: [send], ended: [], poses: new Map([[send, 'Rotom']]) }
    expect(heldBySim(log, claim, seen)).toEqual({ shown: true, ended: false })
    expect(() => heldBySim(log, { ...claim, poses: new Map([[send, 'Blissey']]) }, seen)).toThrow(
      'the simulator holds Rotom-Wash',
    )
  })

  it('fails by line on a disguise the simulator does not hold', () => {
    const { log, seen, send } = played()
    const claim = { shown: [send], ended: [], poses: new Map([[send, 'Blissey']]) }
    expect(() => heldBySim(log, claim, { sends: [undefined], ends: 0 })).toThrow(
      `line ${String(send)}: the backend shows a disguise; the simulator holds none`,
    )
    expect(() => heldBySim(log, claim, { sends: ['Tyranitar'], ends: 0 })).toThrow(
      'the simulator holds Tyranitar',
    )
    expect(seen.sends).toHaveLength(1)
  })

  it('fails on an end the simulator did not make', () => {
    const { log, end } = played()
    const claim = { shown: [], ended: [end], poses: new Map<number, string>() }
    expect(() => heldBySim(log, claim, { sends: [], ends: 0 })).toThrow(
      'the log ends 1 disguises; the simulator 0',
    )
  })
})
