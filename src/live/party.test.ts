import { describe, expect, it } from 'vitest'

import type { BattleScript } from '../script/events'
import type { Side } from '../script/types'
import { followOrder, sendInSwap } from './party'

// Scene: BattleParty_Swap swaps two pointers of the party, the front's and the incoming
// Pokémon's, and leaves every other slot as it was.
describe('sendInSwap', () => {
  it('swaps the entries at the two slots and leaves the rest', () => {
    const order = [4, 0, 2, 5]
    expect(sendInSwap(order, 0, 2)).toEqual([2, 0, 4, 5])
    expect(order).toEqual([4, 0, 2, 5])
  })

  it('changes nothing when the two slots are one', () => {
    expect(sendInSwap([4, 0, 2], 1, 1)).toEqual([4, 0, 2])
  })

  it('refuses a slot the party does not have', () => {
    expect(() => sendInSwap([4, 0], 0, 2)).toThrow('the party of 2 has no slot 2')
    expect(() => sendInSwap([4, 0], 3, 0)).toThrow('the party of 2 has no slot 3')
  })
})

const sentIn = (side: Side, index: number) => ({ kind: 'switchIn', who: { side, index } })

const script = (...events: object[]) => events as unknown as BattleScript['events']

// Scene: a lead and three send-ins of the near side with one of the far side between them. The
// front takes each incoming member's place and the incoming member the front's.
describe('followOrder', () => {
  const first = [2, 0, 1, 3]

  it('swaps the front with each send-in of the side, in the order of the log', () => {
    const events = script(
      sentIn('near', 2),
      { kind: 'turn', number: 1 },
      sentIn('near', 3),
      sentIn('far', 1),
      sentIn('near', 2),
      sentIn('near', 0),
    )
    expect(followOrder(first, events, 'near')).toEqual([0, 2, 1, 3])
  })

  it('keeps the first order for a script with no send-in of the side', () => {
    expect(followOrder(first, script(sentIn('far', 1)), 'near')).toEqual(first)
    expect(followOrder(first, script(), 'near')).toEqual(first)
  })

  it('reads the far side by its own events', () => {
    expect(followOrder([1, 0], script(sentIn('far', 0)), 'far')).toEqual([0, 1])
  })

  // Scene: a double. Both leads come in, then one Pokémon comes in on the right and one on the left.
  it('swaps the place that each send-in of a double names', () => {
    const at = (position: string, index: number) => ({
      kind: 'switchIn',
      who: { side: 'near', index, position },
    })
    const events = script(at('left', 2), at('right', 0), at('right', 3), at('left', 0))
    expect(followOrder(first, events, 'near')).toEqual([0, 3, 1, 2])
  })

  // Scene: a double. Ally Switch changes the places of a side's two Pokémon in place, and a
  // send-in after it names the place it comes into by the log's letter, which is the new one.
  it('swaps the two places of a side at an Ally Switch, and no other side', () => {
    const swap = (side: Side) => ({ kind: 'swap', who: { side, index: 0, position: 'left' } })
    const at = (position: string, index: number) => ({
      kind: 'switchIn',
      who: { side: 'near', index, position },
    })
    expect(followOrder(first, script(swap('near')), 'near')).toEqual([0, 2, 1, 3])
    expect(followOrder(first, script(swap('far')), 'near')).toEqual(first)
    expect(followOrder(first, script(swap('far')), 'far')).toEqual([0, 2, 1, 3])
    const events = script(swap('near'), at('left', 3), swap('near'), at('right', 1))
    expect(followOrder(first, events, 'near')).toEqual([2, 1, 3, 0])
  })

  it('refuses a send-in of a Pokémon the order lacks', () => {
    expect(() => followOrder(first, script(sentIn('near', 7)), 'near')).toThrow('no slot')
  })
})
