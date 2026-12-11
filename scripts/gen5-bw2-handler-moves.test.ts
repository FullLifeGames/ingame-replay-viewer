import { describe, expect, it } from 'vitest'

import { trappingMoves } from './gen5-bw2-handler-moves'
import { HANDLER_MOVES_INPUT } from './gen5-bw2-handler-moves.fixtures'

const { movesC } = HANDLER_MOVES_INPUT

// Scene: Umbreon's Mean Look traps Jirachi. The game traps by HandlerSpiderWeb, which one adder
// gives to every move of sMoveEventAddTable that traps, so the backend plays the trap for the
// moves the table serves that handler and no list of ours (#195).
describe('the moves that trap by HandlerSpiderWeb', () => {
  it("names the moves whose adder returns the handler's table, in the table's order", () => {
    expect(trappingMoves(movesC)).toEqual(['MOVE_BLOCK', 'MOVE_SPIDER_WEB', 'MOVE_MEAN_LOOK'])
  })

  it('reads past comments', () => {
    const commented = movesC.replace(
      '{ MOVE_SPIDER_WEB, EventAddTrapping },',
      '/* { MOVE_CURSE, EventAddTrapping }, */ { MOVE_SPIDER_WEB, EventAddTrapping },',
    )
    expect(trappingMoves(commented)).toEqual(['MOVE_BLOCK', 'MOVE_SPIDER_WEB', 'MOVE_MEAN_LOOK'])
  })

  it('refuses a source where the handler serves no move, by its name', () => {
    const none = movesC.replaceAll(', HandlerSpiderWeb }', ', HandlerSpiderWebGone }')
    expect(() => trappingMoves(none)).toThrow(
      new Error('HandlerSpiderWeb serves no move of sMoveEventAddTable'),
    )
  })
})
