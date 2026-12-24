import { describe, expect, it } from 'vitest'

import { RoomPlan, type RoomScene } from './gen5-room-plan'

/** The scenes of a run whose picks all show, at menus that allow a switch or not. */
function scenes(turns: number, canSwitch: readonly boolean[] = []): (RoomScene | undefined)[] {
  const plan = new RoomPlan(turns)
  const list: (RoomScene | undefined)[] = []
  for (let at = 0; at < 12; at += 1) {
    const scene = plan.next(canSwitch[at] ?? true)
    list.push(scene)
    if (scene === undefined) break
    plan.played(scene, true)
  }
  return list
}

describe("the scenes of the run in Showdown's battle room (#247)", () => {
  it('plays each scene once, then plain turns', () => {
    expect(scenes(5)).toEqual(['tap', 'replaced', 'keys', 'own', 'cancel', undefined])
    expect(scenes(3)).toEqual(['tap', 'replaced', 'keys', undefined])
    expect(scenes(7).slice(5)).toEqual(['more', 'more', undefined])
  })

  // Scene: the Pokémon flinched, so the log shows no move of it.
  it('plays a scene again whose pick the log cannot show, twice at most', () => {
    const plan = new RoomPlan(1)
    for (let at = 0; at < 3; at += 1) {
      expect(plan.next(true)).toBe('tap')
      plan.played('tap', false)
    }
    expect(plan.next(true)).toBeUndefined()
  })

  // Scene: the foe traps the player's Pokémon at the second menu.
  it('puts the switch off while the player may not switch', () => {
    expect(scenes(3, [true, false])).toEqual(['tap', 'keys', 'replaced', undefined])
    expect(scenes(2, [true, false, true])).toEqual(['tap', 'more', 'replaced', undefined])
    expect(scenes(2, [true, false, false, false])).toEqual(['tap', 'more', 'more', undefined])
  })
})
