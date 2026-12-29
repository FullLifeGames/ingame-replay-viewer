import { describe, expect, it } from 'vitest'

import GEN5OU from '../../test/fixtures/replays/gen5ou-2718717830.json'
import GEN9OU from '../../test/fixtures/replays/gen9ou-2719598518.json'
import RANDOM from '../../test/fixtures/replays/gen9randombattle-2719775756.json'
import { NO_BATTLE, receive } from '../live/battle'
import { buildBattleScript } from '../script/build'
import { apartSummary, droppedRow, rowParts } from './not-shown-list'
import { notShownList } from './not-shown-parts'

const spacer = droppedRow({ line: 0, reason: 'spacer', text: '|' })
const chat = droppedRow({ line: 1, reason: 'chat', text: '|c|a|hi' })
const upkeep = droppedRow({ line: 2, reason: 'upkeep', text: '|upkeep' })

// Scene: the list's noise sits apart, on every page (#204, #229).
describe('notShownList', () => {
  it('parts the rows that leave nothing out of the battle from the rest, each with its counts', () => {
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

// Scene: live play stands at turn 1. Its log is the server's lines without chat and the timer, and
// the list's heading counted up to 26 lines that leave nothing out of the battle (#270). Every one
// is still in the list, in its closed part.
describe.each([GEN5OU, GEN9OU, RANDOM])('the list of $id at turn 1', ({ log }) => {
  const start = log.slice(0, log.indexOf('\n|turn|1\n') + '\n|turn|1\n'.length)
  const played = receive(NO_BATTLE, `>battle-x\n|init|battle\n${start}`).log
  const rows = buildBattleScript(played, 'p1').dropped.map(droppedRow)

  it('starts at 0 and keeps every row', () => {
    const list = notShownList(rows)
    expect(rows.length).toBeGreaterThan(5)
    expect(list.heading).toBe('Not shown in the game (0)')
    expect(list.rows).toEqual([])
    expect(list.apart?.rows).toEqual(rows.map(rowParts))
  })

  it('counts a row that leaves something out', () => {
    const list = notShownList([...rows, chat])
    expect(list.heading).toBe('Not shown in the game (1)')
    expect(list.rows.length + (list.apart?.rows.length ?? 0)).toBe(rows.length + 1)
  })
})
