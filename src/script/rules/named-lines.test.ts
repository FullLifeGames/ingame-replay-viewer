// The lines the census's rests name that were dropped by a keyword the rules did not read (#171):
// Poltergeist's item, the confusion of a rampage's end (`[fatigue]`) and Imposter's transform. Each
// becomes the event its kind gives; another activation that names an item stays dropped by name.
import { describe, expect, it } from 'vitest'

import { eventsAt, gen8ScriptOf, gen9ScriptOf, NEXT } from '../testing'

const DUGTRIO = { side: 'near', index: 0 } as const
const TYRANITAR = { side: 'far', index: 0 } as const

const droppedAfterLeads = (script: ReturnType<typeof gen8ScriptOf>) =>
  script.dropped.filter(({ line }) => line >= NEXT)

describe("Poltergeist's activation", () => {
  it('names the item it attacks with', () => {
    const script = gen8ScriptOf(
      '|move|p1a: Dugtrio|Poltergeist|p2a: Tyranitar',
      '|-activate|p2a: Tyranitar|move: Poltergeist|Leftovers',
    )
    expect(droppedAfterLeads(script)).toEqual([])
    expect(eventsAt(script, NEXT + 1)).toEqual([
      {
        kind: 'effectActivate',
        line: NEXT + 1,
        who: TYRANITAR,
        effect: { name: 'Poltergeist', kind: 'move' },
        item: 'Leftovers',
      },
    ])
  })

  it("keeps Symbiosis's item a dropped line by its keyword", () => {
    const line = '|-activate|p2a: Tyranitar|ability: Symbiosis|Leftovers|[of] p1a: Dugtrio'
    const script = gen8ScriptOf(line)
    expect(eventsAt(script, NEXT)).toEqual([])
    expect(droppedAfterLeads(script)).toEqual([
      {
        line: NEXT,
        text: line,
        reason: 'unsupported',
        detail: 'its mark [item], which the viewer does not read yet',
      },
    ])
  })
})

describe('the confusion of a rampage that ends', () => {
  it('starts confusion marked as fatigue', () => {
    const script = gen8ScriptOf('|-start|p1a: Dugtrio|confusion|[fatigue]')
    expect(droppedAfterLeads(script)).toEqual([])
    expect(eventsAt(script, NEXT)).toEqual([
      {
        kind: 'effectStart',
        line: NEXT,
        who: DUGTRIO,
        effect: { name: 'confusion' },
        fatigue: true,
      },
    ])
  })
})

describe("Imposter's transform", () => {
  it('turns its holder into the foe, caused by the ability', () => {
    const script = gen9ScriptOf(
      '|switch|p2a: Ditto|Ditto|100/100',
      '|-transform|p2a: Ditto|p1a: Dugtrio|[from] ability: Imposter',
    )
    expect(droppedAfterLeads(script)).toEqual([])
    expect(eventsAt(script, NEXT + 1)).toEqual([
      {
        kind: 'transform',
        line: NEXT + 1,
        who: { side: 'far', index: 1 },
        into: DUGTRIO,
        cause: { name: 'Imposter', kind: 'ability' },
      },
    ])
  })
})
