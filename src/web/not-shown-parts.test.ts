import { describe, expect, it } from 'vitest'

import { apartSummary, droppedRow, rowParts } from './not-shown-list'
import { notShownList } from './not-shown-parts'

const spacer = droppedRow({ line: 0, reason: 'spacer', text: '|' })
const chat = droppedRow({ line: 1, reason: 'chat', text: '|c|a|hi' })
const upkeep = droppedRow({ line: 2, reason: 'upkeep', text: '|upkeep' })

// Scene: the list's noise sits apart, on every page (#204, #229).
describe('notShownList', () => {
  it('parts the rows that hold nothing to show from the rest, each with its counts', () => {
    expect(notShownList([spacer, chat, upkeep])).toEqual({
      heading: 'Not shown in the game (1)',
      counts: ['chat, or someone joining or leaving (1)'],
      rows: [rowParts(chat)],
      apart: {
        summary: apartSummary(2),
        counts: ['a line with nothing to show (1)', "the server's end-of-turn mark (1)"],
        rows: [rowParts(spacer), rowParts(upkeep)],
      },
    })
  })

  it('has no closed part for a list without such a row', () => {
    expect(notShownList([chat])).not.toHaveProperty('apart')
    expect(notShownList([]).apart).toBeUndefined()
  })
})
