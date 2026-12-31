// The add-on's look at what the client sends (#247): it passes on that the player picked, and never
// what. Names, rooms and the lines sent are invented.
import { describe, expect, it } from 'vitest'

import { RELAY_KEYS } from '../../live/relay'
import { wrapSend, type Client } from './client'
import { addonOf as pageOf, startPageHalf } from './page'
import { startRoomHalf } from './room-half'
import { startShowdownHalf } from './showdown'
import {
  addonOf,
  FakeClock,
  fakeClient,
  FakeWindow,
  inRoom,
  JOIN,
  MOVE,
  OTHER,
  ROOM,
  sharedStore,
  TURN,
} from './testing'

type Send = (...args: unknown[]) => unknown

/** A client's `send` wrapped for ROOM, and the words the wrapper passed on. */
function wrapped(followed: () => string | undefined = () => ROOM) {
  const fake = fakeClient()
  const words: string[] = []
  wrapSend(fake.client, followed, (word) => words.push(word))
  return { ...fake, words, send: fake.client.send as Send }
}

const PICKS = [
  '/choose move 1|7',
  '/choose switch 3|7',
  '/choose move 4 terastallize|7',
  '/choose move 1 1, move 2 -1|5',
  '/choose pass, switch 3|5',
  '/choose move 2',
]

/** Chat, private messages, the login and every other command: none is looked at further. */
const OTHERS: readonly (readonly unknown[])[] = [
  ['good luck', ROOM],
  ['/choose move 1|7', OTHER],
  ['/choose move 1|7', ''],
  ['/choose move 1|7'],
  ['/choose move 1|7', true],
  ['/choose move 1|7', [ROOM]],
  [['/choose move 1|7'], ROOM],
  ['/pm Bob, my password is hunter2', ''],
  ['/pm Bob, /choose move 1', ROOM],
  ['/trn Alice,0,an-assertion', ''],
  ['|/choose move 1|7', ROOM],
  ['/choose team 123456|7', ROOM],
  ['/team 123456|7', ROOM],
  ['/choose pass, pass|7', ROOM],
  ['/chooser move 1', ROOM],
  ['/undoing', ROOM],
  ['/leave ' + ROOM, ROOM],
]

describe('the wrapper on the client’s send', () => {
  it.each(PICKS)('says `picked` for %s', (text) => {
    const { send, words } = wrapped()
    send(text, ROOM)
    expect(words).toEqual(['picked'])
  })

  it.each(['/undo', '/undo |7'])('says `undone` for %s', (text) => {
    const { send, words } = wrapped()
    send(text, ROOM)
    expect(words).toEqual(['undone'])
  })

  it.each(OTHERS)('passes nothing on for %j in %j', (...args) => {
    const { send, words, sent } = wrapped()
    send(...args)
    expect(words).toEqual([])
    expect(sent.map((call) => call.args)).toEqual([args])
  })

  it('passes nothing on while no battle is followed, though the room is missing too', () => {
    const { send, words } = wrapped(() => undefined)
    send('/choose move 1|7')
    send('/choose move 1|7', ROOM)
    expect(words).toEqual([])
  })

  it('leaves this, the arguments and the result as the client has them', () => {
    const seen: unknown[] = []
    const client: Client = {
      receive: () => undefined,
      send: function (this: unknown, ...args: unknown[]) {
        seen.push(this, ...args)
        return 'sent'
      },
    }
    wrapSend(
      client,
      () => ROOM,
      () => undefined,
    )
    const self = {}
    expect((client.send as Send).call(self, '/choose move 1|7', ROOM, 3)).toBe('sent')
    expect(seen).toEqual([self, '/choose move 1|7', ROOM, 3])
    expect(seen[0]).toBe(self)
  })

  it('throws what the client throws, and then says nothing', () => {
    const words: string[] = []
    const client: Client = {
      receive: () => undefined,
      send: () => {
        throw new Error('the client’s own')
      },
    }
    wrapSend(
      client,
      () => ROOM,
      (word) => words.push(word),
    )
    expect(() => client.send('/undo', ROOM)).toThrow('the client’s own')
    expect(words).toEqual([])
  })

  it('keeps an error of ours to itself', () => {
    const fake = fakeClient()
    wrapSend(
      fake.client,
      () => ROOM,
      () => {
        throw new Error('ours')
      },
    )
    expect(() => fake.client.send('/undo', ROOM)).not.toThrow()
    expect(fake.sent).toHaveLength(1)
  })
})

/** The new client's shape: `send` sits on the prototype and reads `this`. */
class NewClient {
  readonly sent: (readonly [string, string | undefined])[] = []
  isOffline = false
  readonly received: string[] = []
  receive(msg: string): void {
    this.received.push(msg)
  }
  send(msg: string, roomid?: string): void {
    this.sent.push([msg, roomid])
  }
}

const SHAPES = ['app', 'PS'] as const

/** One Showdown tab with both halves, each with its page joined and the battle's first request. */
function oneTab(shape: (typeof SHAPES)[number], join = true) {
  const shared = sharedStore()
  const clock = new FakeClock()
  const window = new FakeWindow()
  const fake = fakeClient()
  const client = shape === 'app' ? fake.client : new NewClient()
  window[shape] = client
  startShowdownHalf(window, shared.tab(), clock, 'first')
  const room = startRoomHalf(window, clock)
  const page = new FakeWindow({ mark: true })
  startPageHalf(page, shared.tab(), clock.now)
  const tab = addonOf(page)
  const frame = pageOf(room.store, clock.now)
  if (join) {
    tab.join()
    frame.join()
  }
  const receive = (...texts: string[]) => {
    for (const text of texts) (client.receive as Send).call(client, text)
  }
  receive(inRoom(JOIN), inRoom(MOVE))
  /** The player's own click, as the client sends it. */
  const click = (text: string, target = ROOM) => {
    ;(client.send as Send).call(client, text, target)
  }
  const owns = () => [tab.battle()?.own, frame.battle()?.own]
  return { shared, window, client, fake, tab, frame, receive, click, owns, room }
}

describe.each(SHAPES)('a pick among Showdown’s buttons, the client as %s', (shape) => {
  it('reaches both pages, and Cancel takes it back', () => {
    const { click, owns, receive } = oneTab(shape)
    click('/choose move 2 -2 terastallize|7')
    expect(owns()).toEqual([7, 7])
    receive(inRoom('|inactive|Bob has 90 seconds left.'))
    expect(owns()).toEqual([7, 7])
    click('/undo |7')
    expect(owns()).toEqual([undefined, undefined])
  })

  it('keeps no part of the command', () => {
    const { click, frame, tab } = oneTab(shape)
    click('/choose move 3 -2 terastallize|7')
    for (const value of [tab.battle(), frame.battle()]) {
      const stored = JSON.stringify(value)
      expect(stored).toContain('"own":7')
      expect(stored).not.toMatch(/choose|move 3|-2|terastallize/)
    }
  })

  it('writes nothing before a press of Join my battle', () => {
    const { click, shared, frame } = oneTab(shape, false)
    click('/choose move 2|7')
    expect([...shared.values.keys()]).toEqual([])
    frame.join()
    expect(frame.battle()?.own).toBe(7)
  })

  // The server takes a choice under other names too, and the client sends them as typed.
  it.each(['/move Surf', '/switch Tyranitar', '/choose default', '/team 312456'])(
    'keeps the reason of a refused choice typed as %s to the tab',
    (text) => {
      const { click, frame, tab, receive } = oneTab(shape)
      click(text)
      receive(inRoom("|error|[Unavailable choice] Can't move: Tyranitar's Surf is disabled"))
      for (const page of [tab, frame]) {
        expect(page.battle()?.messages.at(-1)).toBe('|error|[Unavailable choice]')
      }
    },
  )

  it('tells both pages why a pick of the game’s is refused', () => {
    const why = "|error|[Unavailable choice] Can't move: Dragonite's Splash is disabled"
    const { frame, tab, receive } = oneTab(shape)
    frame.choose('move 1|7')
    receive(inRoom(why))
    for (const page of [tab, frame]) expect(page.battle()?.messages.at(-1)).toBe(why)
  })

  // Scenes: the player types a move after the game's pick, or clicks one just before it.
  it.each([true, false])('names no move of another pick beside the game’s, typed: %s', (typed) => {
    const { click, frame, tab, receive } = oneTab(shape)
    if (!typed) click('/choose move 2|7')
    frame.choose('move 1|7')
    if (typed) click('/move Surf')
    receive(inRoom("|error|[Unavailable choice] Can't move: Dragonite's Surf is disabled"))
    for (const page of [tab, frame]) {
      expect(JSON.stringify(page.battle()?.messages)).not.toContain("Dragonite's Surf")
      expect(JSON.stringify(page.battle())).not.toContain('/choose')
    }
  })

  it('goes with the next turn’s request', () => {
    const { click, owns, receive } = oneTab(shape)
    click('/choose move 2|7')
    receive(inRoom(TURN), inRoom(MOVE.replace('"rqid":7', '"rqid":9')))
    expect(owns()).toEqual([undefined, undefined])
  })

  it.each(['tab', 'frame'] as const)(
    'is never the add-on’s own pick from the %s’s page, in either half',
    (from) => {
      const page = oneTab(shape)
      page[from].choose('move 1|7')
      expect(page[from].sent()?.refused).toBeUndefined()
      expect(page.owns()).toEqual([undefined, undefined])
    },
  )

  it.each(['tab', 'frame'] as const)('goes when the %s’s page picks after it', (from) => {
    const page = oneTab(shape)
    page.click('/choose move 2|7')
    page[from].choose('move 1|7')
    expect(page.owns()).toEqual([undefined, undefined])
  })

  it('counts again after the add-on’s own pick', () => {
    const { click, owns, frame } = oneTab(shape)
    frame.choose('move 1|7')
    click('/choose switch 3|7')
    expect(owns()).toEqual([7, 7])
  })

  it('says nothing of a pick in another room', () => {
    const { click, owns } = oneTab(shape)
    click('/choose move 2|7', OTHER)
    expect(owns()).toEqual([undefined, undefined])
  })

  it('counts for nothing while the client is offline', () => {
    const { client, click, owns } = oneTab(shape)
    Object.assign(client, shape === 'app' ? { isDisconnected: true } : { isOffline: true })
    click('/choose move 2|7')
    expect(owns()).toEqual([undefined, undefined])
  })

  it('writes the value once for one pick', () => {
    const { click, room } = oneTab(shape)
    let writes = 0
    room.store.listen(RELAY_KEYS.battle, () => (writes += 1))
    click('/choose move 2|7')
    click('/choose move 2|7')
    expect(writes).toBe(1)
  })
})
