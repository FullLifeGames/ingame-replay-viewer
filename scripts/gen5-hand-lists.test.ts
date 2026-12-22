import { describe, expect, it } from 'vitest'

import { handlerFaults } from './gen5-bw2-move-ids'
import { casesOf, type HandList, handListFaults, servedIds } from './gen5-hand-lists'
import { HAND_LISTS_INPUT } from './gen5-hand-lists.fixtures'

const faults = (held: string[], game: HandList['game']) =>
  handListFaults({ list: 'LIST', held, game }, HAND_LISTS_INPUT)

// Scene: a new pin gives a handler another move, or a hand list gains a name that another handler
// of the game serves (#158).
describe('handListFaults', () => {
  it.each([
    ['moves', ['trick', 'switcheroo'], servedIds('move', 'HandlerSwap')],
    ['abilities', ['ironbarbs', 'static'], servedIds('ability', 'HandlerSpiky', 'HandlerOther')],
    ['items', ['lifeorb'], servedIds('item', 'HandlerOrb')],
  ])('finds none in a list of the %s that its handlers serve', (_, held, game) => {
    expect(faults(held, game)).toEqual([])
  })

  it('names what a list lacks and what it holds too many', () => {
    const game = servedIds('move', 'HandlerSwap')
    expect(faults(['trick'], game)).toEqual(['LIST lacks switcheroo'])
    expect(faults(['trick', 'switcheroo', 'curse'], game)).toEqual(['LIST holds curse too many'])
  })

  it('fails by name on a handler that serves nothing', () => {
    expect(() => faults(['trick'], servedIds('move', 'HandlerGone'))).toThrow(
      'HandlerGone serves nothing of sMoveEventAddTable',
    )
  })

  it("holds a list to a function's cases, by the constants of its names", () => {
    const game = casesOf('flowC', 'WeatherHurts', [
      ['Sand', 'BTL_WEATHER_SANDSTORM'],
      ['Hail', 'BTL_WEATHER_HAIL'],
      ['Rain', 'BTL_WEATHER_RAIN'],
      ['Snow', undefined],
    ])
    expect(faults(['Sand', 'Hail'], game)).toEqual([])
    expect(faults(['Sand', 'Rain'], game)).toEqual(['LIST lacks Hail', 'LIST holds Rain too many'])
  })
})

// Scene: a reason of HAND_MOVE_IDS names the handler of a move's own sequence (#226). The handler
// must serve what the declaration holds, or the reason names a sequence that is another move's.
describe('handlerFaults', () => {
  const served = (handler: string) => servedIds('move', handler)(HAND_LISTS_INPUT)
  const faultsOf = (ids: string[], handlers: string[], beside?: Record<string, string>) =>
    handlerFaults('file.ts name', ids, { handlers, ...(beside && { beside }) }, served)

  it('finds none where the handlers serve every move or a reason stands beside one', () => {
    expect(faultsOf(['trick'], ['HandlerSwap'])).toEqual([])
    expect(faultsOf(['trick', 'yawn'], ['HandlerSwap'], { yawn: 'its data' })).toEqual([])
  })

  it('fails by name on an entry with a wrong handler', () => {
    expect(faultsOf(['curse'], ['HandlerSwap'])).toEqual([
      'file.ts name: HandlerSwap serves none of its moves',
      'file.ts name: no handler it names serves curse',
    ])
  })

  it('names a reason beside a move that a named handler serves, or that it holds no more', () => {
    expect(faultsOf(['trick'], ['HandlerSwap'], { trick: 'a', yawn: 'b' })).toEqual([
      'file.ts name: a named handler serves trick, which holds a reason beside them',
      'file.ts name: it holds no yawn, which has a reason',
    ])
  })
})
