// The dry spec of the module's live battle (#194): the whole run of scripts/wasm-live.ts without the
// module. The dry game (wasm-live-dry.ts) holds the stream the page's player writes and answers each
// menu as its keys pick; the simulator, the player, the acts and the checks are the run's own.
import { describe, expect, it } from 'vitest'

import { decodeText, encodeText } from '../src/gen3/text/charset'
import { BAG_LINE } from '../src/web/live/emerald-words'
import { SAID } from '../src/web/practice/live-said'
import { DryGame, dryRun } from './wasm-live-dry.ts'
import { checkScenes } from './wasm-live-report.ts'
import { REVIVAL } from './wasm-live-revival.ts'
import { LIVE_SEEDS } from './wasm-live-seeds.ts'

const LIMIT = { timeout: 60_000 }

describe('a whole Gen 9 OU battle played by keys (#194)', () => {
  // Scene: Pawmot revives a fainted team mate through the game's list (#231).
  it('holds a revival in the pinned battle of the revive run', LIMIT, () => {
    const { result, printed } = dryRun(LIVE_SEEDS.revive, undefined, REVIVAL)
    expect(() => {
      checkScenes('revive', result.scenes)
    }).not.toThrow()
    expect(result.scenes.revived).toBeGreaterThan(0)
    // The game keeps the move's name on one line with a no-break space.
    expect(printed.filter((line) => /^Pawmot used Revival\sBlessing!$/.test(line))).toHaveLength(1)
    expect(result.parties.compared).toBe(12 * result.menus)
  })

  it(
    'holds each scene of the criterion in the pinned battle, and the near side wins',
    LIMIT,
    () => {
      const { result, printed } = dryRun(LIVE_SEEDS.near)
      const { moves, switches, forced, teras, bag, locked, refused } = result.scenes
      expect(moves).toBeGreaterThan(5)
      expect(switches).toBeGreaterThan(0)
      expect(forced).toBeGreaterThan(0)
      expect({ teras, bag, locked }).toEqual({ teras: 1, bag: 1, locked: 1 })
      expect(refused).toBeGreaterThan(0)
      const lines = [BAG_LINE, SAID.reasons.disabled, "Can't switch: The active Pokémon is trapped"]
      // As the game's charset reads them.
      const read = lines.map((line) => decodeText(encodeText(line)))
      expect(read.filter((line) => !printed.includes(line))).toEqual([])
      expect(result.winner).toBe('p1')
      expect(result.outcome).toBe('nearWon')
      expect(result.parties.menus).toBe(result.menus)
      expect(result.parties.compared).toBe(12 * result.menus)
    },
  )

  it('holds a second battle that the far side wins', LIMIT, () => {
    const { result } = dryRun(LIVE_SEEDS.far)
    expect(result.winner).toBe('p2')
    expect(result.outcome).toBe('farWon')
  })

  it('plays the same battle from the same seed', LIMIT, () => {
    const [once, again] = [dryRun(LIVE_SEEDS.far), dryRun(LIVE_SEEDS.far)]
    expect(once.result.choices.length).toBeGreaterThan(10)
    expect(again.result.choices).toEqual(once.result.choices)
  })

  it('fails when the game reports another outcome than the simulator', LIMIT, () => {
    class Wrong extends DryGame {
      override outcome() {
        return super.outcome() === 'none' ? ('none' as const) : ('nearWon' as const)
      }
    }
    expect(() => dryRun(LIVE_SEEDS.far, (stream) => new Wrong(stream))).toThrow(
      'the game’s outcome is nearWon, but the simulator’s winner is Bob (farWon)',
    )
  })

  it('fails at the menu where a Pokémon of the game differs from the request', LIMIT, () => {
    class Hurt extends DryGame {
      override mon(side: 'near' | 'far', slot: number) {
        const mon = super.mon(side, slot)
        return side === 'far' && slot === 4 ? { ...mon, hp: mon.hp - 1 } : mon
      }
    }
    expect(() => dryRun(LIVE_SEEDS.far, (stream) => new Hurt(stream))).toThrow(
      'menu 1: far slot 5 (Dondozo): HP 99 in the game, 100 in Showdown’s request',
    )
  })
})
