import { describe, expect, it } from 'vitest'

import { anotherTab, inRoom, JOIN, liveTabs, MOVE, ROOM, TURN } from '../addon/testing'
import { joinGame } from './join'

// Scene: the player takes a pick back with Showdown's Cancel, or makes the battle private (#260).
// The Showdown half and the page half of the add-on run over one fake store.

const HIDDEN = `${ROOM}-abc123pw`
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
    // The game that handed the pick out says that it was sent (`ownStands`).
    expect(said).toEqual({ own: 7, undone: undefined })
    click('/undo |7')
    expect(said).toEqual({ own: undefined, undone: 7 })
    expect(line()).toBe('')
    receive(CANT_UNDO)
    expect(said).toEqual({ own: 7, undone: undefined })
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

// Until Showdown says otherwise the Cancel stands, also while the tab cannot say so.
describe('a Cancel on Showdown over a tab that goes and comes', () => {
  function cancelled() {
    const tabs = joined()
    tabs.page.chose({ press: 1, choice: 'move 1|7' })
    tabs.click('/undo |7')
    return tabs
  }

  /** The player reloads the Showdown tab: the old one closes, a new one joins the battle. */
  function reload(tabs: ReturnType<typeof cancelled>) {
    tabs.showdown.fire('pagehide')
    expect(tabs.said.undone).toBe(7)
    tabs.clock.advance(1000)
    const second = anotherTab(tabs, 'second')
    second.receive(inRoom(JOIN), inRoom(MOVE))
    return second
  }

  it('stands while the tab is closed, and after it joined anew', () => {
    const tabs = cancelled()
    reload(tabs)
    expect(tabs.said).toEqual({ own: undefined, undone: 7 })
  })

  it('goes with a pick on Showdown in the new tab', () => {
    const tabs = cancelled()
    reload(tabs).client.send('/choose move 2|7', ROOM)
    expect(tabs.said).toEqual({ own: 7, undone: undefined })
  })
})

describe('a battle made private in the middle', () => {
  const rename = (from: string, to: string) => inRoom(`|noinit|rename|${to}|Alice vs. Bob`, from)

  it('goes on under its new ID, and a pick handed out before goes to the new room', () => {
    const { page, receive, sent, calls, line, clock } = joined()
    receive(rename(ROOM, HIDDEN))
    clock.advance(3 * 60 * 60 * 1000)
    receive(inRoom(TURN, HIDDEN), inRoom(MOVE.replace('"rqid":7', '"rqid":8'), HIDDEN))
    expect(calls).not.toContain('rejoin')
    expect(calls.at(-1)).toMatch(new RegExp(`^${HIDDEN} \\|request`))
    expect(line()).toBe('')
    page.chose({ press: 1, choice: 'move 1|8' })
    expect(sent.at(-1)?.args).toEqual(['/choose move 1|8', HIDDEN])
    expect(calls.at(-1)).toBe('answered 1 ')
    receive(rename(HIDDEN, ROOM), inRoom('|\n|win|Alice'))
    expect(line()).toBe('Alice won.')
    expect(calls).not.toContain('rejoin')
  })
})
