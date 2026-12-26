import { describe, expect, it } from 'vitest'

import { inRoom, JOIN, liveTabs, MOVE, ROOM } from '../addon/testing'
import { joinGame } from './join'

// Scene: the player takes a pick back with Showdown's Cancel (#260).
// The Showdown half and the page half of the add-on run over one fake store.

const CANT_UNDO = inRoom("|error|[Invalid choice] Can't undo: it would leak information")

function joined() {
  const tabs = liveTabs()
  const said: { own: number | undefined; undone: number | undefined } = {
    own: undefined,
    undone: undefined,
  }
  const calls: string[] = []
  const lines: string[] = []
  const page = joinGame({
    addon: tabs.addon,
    live: {
      receive: (room, text) => calls.push(`${room} ${text}`),
      rejoin: () => calls.push('rejoin'),
      answered: (press, refusal) => calls.push(`answered ${String(press)} ${refusal ?? ''}`),
      own: (request) => {
        said.own = request
      },
      undone: (request) => {
        said.undone = request
      },
    },
    say: (line) => lines.push(line),
    wait: () => undefined,
  })
  page.join()
  tabs.receive(inRoom(JOIN), inRoom(MOVE))
  const click = (text: string, room = ROOM) => tabs.client.send(text, room)
  return { ...tabs, page, said, calls, click, line: () => lines.at(-1) }
}

describe('a Cancel on Showdown', () => {
  it('reaches the game after its own pick, and its refusal takes it back', () => {
    const { page, said, click, receive, line } = joined()
    page.chose({ press: 1, choice: 'move 1|7' })
    expect(said).toEqual({ own: undefined, undone: undefined })
    click('/undo |7')
    expect(said).toEqual({ own: undefined, undone: 7 })
    expect(line()).toBe('')
    receive(CANT_UNDO)
    expect(said).toEqual({ own: undefined, undone: undefined })
  })

  it('takes a pick on Showdown back, and its refusal brings that pick again', () => {
    const { said, click, receive } = joined()
    click('/choose move 2|7')
    click('/undo |7')
    expect(said).toEqual({ own: undefined, undone: 7 })
    receive(CANT_UNDO)
    expect(said).toEqual({ own: 7, undone: undefined })
  })

  it('is over with the next pick and with a new request', () => {
    const { page, said, click, receive } = joined()
    page.chose({ press: 1, choice: 'move 1|7' })
    click('/undo |7')
    click('/choose move 2|7')
    expect(said).toEqual({ own: 7, undone: undefined })
    click('/undo |7')
    receive(inRoom(MOVE.replace('"rqid":7', '"rqid":8')))
    expect(said).toEqual({ own: undefined, undone: undefined })
  })

  it('writes no part of the command', () => {
    const { page, addon, click } = joined()
    page.chose({ press: 1, choice: 'move 1|7' })
    click('/undo |7')
    const { messages, ...rest } = addon.battle() ?? { messages: [] }
    expect(messages).toEqual([JOIN, MOVE])
    expect(JSON.stringify(rest)).toContain('"undone":7')
    expect(JSON.stringify(rest)).not.toMatch(/undo[^n]|move/)
  })
})
