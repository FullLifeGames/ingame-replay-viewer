import { describe, expect, it } from 'vitest'

import { NEXT } from '../../script/testing'
import { Gen3Error } from '../errors'
import { gen9SceneOf } from '../testing'

const revivedSlot = { op: 'maxHp', side: 'far', slot: 0, maxHp: 100, hp: 50 }
/** The game's line of a revival: the species' name, whichever side and nickname (#240). */
const REVIVED = 'Tyranitar was revived and is ready to fight again!'

// A heal of a Pokémon off the field is Revival Blessing's, on a Pokémon that fainted (#163); any
// other bench heal names a state the script does not know, so it fails by its log line (#197).
describe('a heal of a Pokémon off the field', () => {
  const FAINT = [
    '|-damage|p2a: Tyranitar|0 fnt',
    '|faint|p2a: Tyranitar',
    '|switch|p2a: Metagross|Metagross|100/100',
  ]

  it('writes the slot of a fainted Pokémon, whatever the cause', () => {
    const scene = gen9SceneOf(
      '|turn|2',
      ...FAINT,
      '|-heal|p2: Tyranitar|50/100|[from] move: Healing Wish',
    )
    const heal = scene.steps.filter((_, index) => scene.lines[index] === NEXT + 4)
    expect(heal).toEqual([revivedSlot, REVIVED])
  })

  // gen9challengecup6v6--48: the Zorua fainted in its disguise's name, so no faint names it.
  it("takes Revival Blessing's heal for a Pokémon whose faint the log hides", () => {
    const scene = gen9SceneOf(
      '|turn|2',
      '|switch|p2a: Metagross|Metagross|100/100',
      '|-heal|p2: Tyranitar|50/100|[from] move: Revival Blessing',
    )
    expect(scene.steps.filter((_, index) => scene.lines[index] === NEXT + 2)).toEqual([
      revivedSlot,
      REVIVED,
    ])
  })

  it.each([
    ['p1', 'near'],
    ['p2', 'far'],
  ])("says the species of %s's revived Pokémon, not its nickname", (player, side) => {
    const scene = gen9SceneOf(
      '|turn|2',
      `|switch|${player}a: Rocky|Metagross|100/100`,
      `|-damage|${player}a: Rocky|0 fnt`,
      `|faint|${player}a: Rocky`,
      `|switch|${player}a: Shelly|Cloyster|100/100`,
      `|-heal|${player}: Rocky|50/100|[from] move: Revival Blessing`,
    )
    const heal = scene.steps.filter((_, index) => scene.lines[index] === NEXT + 5)
    expect(heal).toEqual([
      expect.objectContaining({ op: 'maxHp', side }),
      'Metagross was revived and is ready to fight again!',
    ])
  })

  it('refuses a heal of a benched Pokémon that never fainted, by its log line', () => {
    const lines = [
      '|turn|2',
      '|switch|p2a: Metagross|Metagross|100/100',
      '|-heal|p2: Tyranitar|50/100|[from] move: Healing Wish',
    ]
    expect(() => gen9SceneOf(...lines)).toThrow(/log line \d+ \(the far side's Tyranitar\)/)
  })

  it('refuses a second heal of a Pokémon the first one revived', () => {
    const lines = [
      '|turn|2',
      ...FAINT,
      '|-heal|p2: Tyranitar|50/100|[from] move: Revival Blessing',
      '|-heal|p2: Tyranitar|90/100|[from] move: Healing Wish',
    ]
    expect(() => gen9SceneOf(...lines)).toThrow(Gen3Error)
  })
})
