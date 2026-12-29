import { describe, expect, it } from 'vitest'

import { type Column, columnRules, wideColumn } from './room-wide'
import { OTHER, ROOM } from './testing'

const COLUMN: Column = { room: ROOM, width: 772, buttons: 627 }

/** Showdown's page with the rule on it, and the events that its window got. */
function page() {
  const style = { textContent: '', isConnected: false }
  const events: string[] = []
  let made = 0
  const document = {
    createElement: () => {
      made += 1
      return style
    },
    head: {
      append: () => {
        style.isConnected = true
      },
    },
  } as unknown as Document
  const put = wideColumn({ document, dispatchEvent: ({ type }) => events.push(type) })
  return { style, events, put, made: () => made }
}

describe('the wider column of a battle room (#268)', () => {
  it('moves the chat, the buttons and the new client’s column of the one room', () => {
    const rules = columnRules(COLUMN).split('\n')
    expect(rules).toEqual([
      `#room-${ROOM} :is(.battle-log, .battle-log-add, .chat-log-add, .battle-userlist, .userlist) { left: 772px !important; }`,
      `#room-${ROOM} .scrollable-battle-container { width: 772px !important; }`,
      `#room-${ROOM} .battle-controls { top: 627px !important; }`,
    ])
  })

  it('leaves the buttons where they are under a frame that covers them', () => {
    expect(columnRules({ ...COLUMN, buttons: undefined })).not.toContain('.battle-controls')
  })

  it('stands in one style of ours, and each change tells the window once', () => {
    const { style, events, put, made } = page()
    put(undefined)
    expect([style.isConnected, events]).toEqual([false, []])
    put(COLUMN)
    put({ ...COLUMN })
    expect(style.isConnected).toBe(true)
    expect(style.textContent).toBe(columnRules(COLUMN))
    expect(events).toEqual(['resize'])
    put({ ...COLUMN, width: 802 })
    expect(style.textContent).toContain('802px')
    expect(style.textContent).not.toContain('772px')
    put({ ...COLUMN, room: OTHER })
    expect(style.textContent).not.toContain(ROOM)
    expect(events).toHaveLength(3)
    expect(made()).toBe(1)
  })

  it('goes with the larger frame', () => {
    const { style, events, put } = page()
    put(COLUMN)
    put(undefined)
    put(undefined)
    expect(style.textContent).toBe('')
    expect(events).toEqual(['resize', 'resize'])
  })
})
