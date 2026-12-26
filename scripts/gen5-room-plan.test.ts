import { describe, expect, it } from 'vitest'

import { bothPlan, type RoomScene, type TopScene, topPlan } from './gen5-room-plan'

/** The scenes of a run whose picks all show, at menus that allow a switch or not. */
function scenes(turns: number, canSwitch: readonly boolean[] = []): (RoomScene | undefined)[] {
  const plan = bothPlan(turns)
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
    expect(scenes(5)).toEqual(['own', 'tap', 'replaced', 'keys', 'cancel', undefined])
    expect(scenes(3)).toEqual(['own', 'tap', 'replaced', undefined])
    expect(scenes(7).slice(5)).toEqual(['more', 'more', undefined])
  })

  // Scene: the Pokémon flinched, so the log shows no move of it.
  it('plays a scene again whose pick the log cannot show, twice at most', () => {
    const plan = bothPlan(1)
    for (let at = 0; at < 3; at += 1) {
      expect(plan.next(true)).toBe('own')
      plan.played('own', false)
    }
    expect(plan.next(true)).toBeUndefined()
  })

  // Scene: the foe traps the player's Pokémon at the second menu.
  it('puts the switch off while the player may not switch', () => {
    expect(scenes(4, [true, true, false])).toEqual(['own', 'tap', 'keys', 'replaced', undefined])
    const three = ['own', 'tap', 'more', 'replaced', undefined]
    expect(scenes(3, [true, true, false, true])).toEqual(three)
    const waited = ['own', 'tap', 'more', 'more', undefined]
    expect(scenes(3, [true, true, false, false, false])).toEqual(waited)
  })

  // Scene: the run in the top screen, whose switch waits where the foe traps the front.
  it('plays the top screen’s scenes, the switch last', () => {
    const plan = topPlan(6)
    const list: (TopScene | undefined)[] = []
    for (const canSwitch of [true, true, true, true, false, true, true]) {
      const scene = plan.next(canSwitch)
      list.push(scene)
      if (scene === undefined) break
      plan.played(scene, true)
    }
    expect(list).toEqual(['own', 'shut', 'cancel', 'turn', 'more', 'swap', undefined])
  })
})
