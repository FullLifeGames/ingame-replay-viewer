import { describe, expect, it } from 'vitest'

import { phraseDetail } from '../../script/details'
import { effectEnded } from './phrases-effect-ends'
import { sceneOf } from './testing'

const NBSP = '\u00a0'

describe('an effect that ends (P1)', () => {
  it.each([
    ['p2a: Tyranitar|Substitute', "The opposing Tyranitar's substitute faded!"],
    ['p1a: Dugtrio|confusion', 'Dugtrio snapped out of its confusion!'],
    ['p1a: Dugtrio|move: Leech Seed|[from] move: Rapid Spin', 'Dugtrio was freed from Leech Seed!'],
    ['p1a: Dugtrio|Encore', 'Dugtrio ended its encore!'],
    ['p1a: Dugtrio|Disable', "Dugtrio's move is no longer disabled!"],
    ['p1a: Dugtrio|move: Fire Spin', `Dugtrio was freed from Fire${NBSP}Spin!`],
    // STRINGID_ILLUSIONWOREOFF (#98).
    ['p1a: Dugtrio|Illusion', "Dugtrio's illusion wore off!"],
    ['p2a: Tyranitar|Illusion', "The opposing Tyranitar's illusion wore off!"],
  ])('words %s', (rest, text) => {
    const { event, mon } = sceneOf('effectEnd', `|-end|${rest}`)
    expect(effectEnded(mon(event.who), event.effect)).toEqual({ text })
  })

  it("words Taunt's end as the game's turn end does (STRINGID_BUFFERENDS)", () => {
    const { event, mon } = sceneOf('effectEnd', '|-end|p2a: Tyranitar|move: Taunt')
    expect(effectEnded(mon(event.who), event.effect)).toEqual({
      text: "The opposing Tyranitar's Taunt wore off!",
    })
  })

  it('names an effect the protocol writes as an ID in words as it ends (#165)', () => {
    const { event, mon } = sceneOf('effectEnd', '|-end|p1a: Dugtrio|quarkdrivespe')
    expect(effectEnded(mon(event.who), event.effect).text).toBe(
      `Dugtrio's Quark${NBSP}Drive wore off!`,
    )
  })

  it('gives an effect without a message our wording and a fallback', () => {
    const { event, mon } = sceneOf('effectEnd', '|-end|p1a: Dugtrio|move: Magnet Rise')
    expect(effectEnded(mon(event.who), event.effect)).toEqual({
      text: `Dugtrio's Magnet${NBSP}Rise wore off!`,
      fallback: { kind: 'phrase', detail: phraseDetail('Magnet Rise ending') },
    })
  })
})
