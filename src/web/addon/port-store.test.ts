import { afterEach, describe, expect, it, vi } from 'vitest'

import { RELAY_KEYS, RELAY_VERSION } from '../../live/relay'
import type { Store } from './gm'
import { addonOf } from './page'
import { portStore } from './port-store'
import { startShowdownHalf } from './showdown'
import { FakeClock, fakeClient, FakeWindow, inRoom, JOIN, MOVE, ROOM, TURN } from './testing'

const WANTED = { version: RELAY_VERSION, at: 1 }
const LATER = { version: RELAY_VERSION, at: 2 }

const open: MessageChannel[] = []

function channel(): MessageChannel {
  const made = new MessageChannel()
  open.push(made)
  return made
}

// An open port keeps vitest's worker alive.
afterEach(() => {
  for (const { port1, port2 } of open.splice(0)) {
    port1.close()
    port2.close()
  }
})

/** Resolves once `to` has handled all that went into `from` before. The store drops the marker. */
function passed(from: MessagePort, to: MessagePort): Promise<void> {
  return new Promise((resolve) => {
    const seen = ({ data }: { data: unknown }) => {
      if (data !== 'marker') return
      to.removeEventListener('message', seen)
      resolve()
    }
    to.addEventListener('message', seen)
    from.postMessage('marker')
  })
}

/** Both directions, twice: an answer to what arrived is through too. */
async function settled({ port1, port2 }: MessageChannel): Promise<void> {
  for (let round = 0; round < 2; round += 1) {
    await passed(port1, port2)
    await passed(port2, port1)
  }
}

/** A store's calls to one listener of `key`. */
function heard(store: Store, key: string) {
  const listener = vi.fn<(value: unknown, remote: boolean) => void>()
  store.listen(key, listener)
  return listener
}

function ends() {
  return { showdown: portStore('showdown'), page: portStore('page'), wire: channel() }
}

function connected() {
  const pair = ends()
  pair.showdown.connect(pair.wire.port1)
  pair.page.connect(pair.wire.port2)
  return pair
}

describe('the tab’s store', () => {
  it('tells its own listeners of a write at once, as not remote', () => {
    const store = portStore('showdown')
    const listener = heard(store, RELAY_KEYS.wanted)
    const value = { ...WANTED }
    store.set(RELAY_KEYS.wanted, value)
    value.at = 9
    expect(listener.mock.calls).toEqual([[WANTED, false]])
    expect(store.get(RELAY_KEYS.wanted)).toEqual(WANTED)
    store.remove(RELAY_KEYS.wanted)
    expect(listener.mock.calls[1]).toEqual([undefined, false])
    expect(store.get(RELAY_KEYS.wanted)).toBeUndefined()
  })

  it('hands a value set on one side to the other as remote', async () => {
    const { showdown, page, wire } = connected()
    const there = heard(showdown, RELAY_KEYS.wanted)
    const here = heard(page, RELAY_KEYS.wanted)
    page.set(RELAY_KEYS.wanted, WANTED)
    await settled(wire)
    expect(there.mock.calls).toEqual([[WANTED, true]])
    expect(showdown.get(RELAY_KEYS.wanted)).toEqual(WANTED)
    expect(here.mock.calls).toEqual([[WANTED, false]])
  })

  // Scene: the frame ends while a join of its page lies in the port.
  it('takes nothing more from the port once it is disconnected', async () => {
    const { showdown, page } = connected()
    page.set(RELAY_KEYS.wanted, WANTED)
    showdown.disconnect()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(showdown.get(RELAY_KEYS.wanted)).toBeUndefined()
  })

  it('brings a value set before the connect', async () => {
    const { showdown, page, wire } = ends()
    showdown.set(RELAY_KEYS.sent, { version: RELAY_VERSION, press: 3 })
    page.set(RELAY_KEYS.wanted, WANTED)
    const listener = heard(page, RELAY_KEYS.sent)
    showdown.connect(wire.port1)
    page.connect(wire.port2)
    await settled(wire)
    expect(listener.mock.calls).toEqual([[{ version: RELAY_VERSION, press: 3 }, true]])
    expect(showdown.get(RELAY_KEYS.wanted)).toEqual(WANTED)
  })

  it('hands a removal over', async () => {
    const { showdown, page, wire } = connected()
    showdown.set(RELAY_KEYS.wanted, WANTED)
    await settled(wire)
    const listener = heard(page, RELAY_KEYS.wanted)
    showdown.remove(RELAY_KEYS.wanted)
    await settled(wire)
    expect(listener.mock.calls).toEqual([[undefined, true]])
    expect(page.get(RELAY_KEYS.wanted)).toBeUndefined()
  })

  // Scene: the frame's page loads anew while the tab still holds the last page's press.
  it.each(['showdown first', 'page first'])(
    'keeps the Showdown tab’s value where both hold one, %s',
    async (order) => {
      const { showdown, page, wire } = ends()
      showdown.set(RELAY_KEYS.wanted, LATER)
      page.set(RELAY_KEYS.wanted, WANTED)
      const connects = [
        () => {
          showdown.connect(wire.port1)
        },
        () => {
          page.connect(wire.port2)
        },
      ]
      for (const connect of order === 'page first' ? connects.reverse() : connects) connect()
      await settled(wire)
      expect(showdown.get(RELAY_KEYS.wanted)).toEqual(LATER)
      expect(page.get(RELAY_KEYS.wanted)).toEqual(LATER)
    },
  )

  // Scene: the page joins right after its connect, while the tab's content is still on its way.
  it('keeps what a side wrote since its connect over the content on its way', async () => {
    const { showdown, page, wire } = ends()
    showdown.set(RELAY_KEYS.wanted, WANTED)
    showdown.set(RELAY_KEYS.sent, { version: RELAY_VERSION, press: 3 })
    showdown.connect(wire.port1)
    page.connect(wire.port2)
    page.remove(RELAY_KEYS.sent)
    page.set(RELAY_KEYS.wanted, LATER)
    await settled(wire)
    for (const store of [showdown, page]) {
      expect(store.get(RELAY_KEYS.wanted)).toEqual(LATER)
      expect(store.get(RELAY_KEYS.sent)).toBeUndefined()
    }
  })

  it('drops the first port at a second connect', async () => {
    const { showdown, page, wire } = connected()
    showdown.set(RELAY_KEYS.wanted, WANTED)
    await settled(wire)
    const next = channel()
    const fresh = portStore('page')
    wire.port2.postMessage({ key: RELAY_KEYS.sent, value: { version: RELAY_VERSION, press: 8 } })
    const close = vi.spyOn(wire.port1, 'close')
    showdown.connect(next.port1)
    fresh.connect(next.port2)
    expect(close).toHaveBeenCalledOnce()
    await settled(next)
    expect(showdown.get(RELAY_KEYS.sent)).toBeUndefined()
    expect(fresh.get(RELAY_KEYS.wanted)).toEqual(WANTED)
    showdown.set(RELAY_KEYS.wanted, LATER)
    await settled(next)
    expect(fresh.get(RELAY_KEYS.wanted)).toEqual(LATER)
    expect(page.get(RELAY_KEYS.wanted)).toEqual(WANTED)
  })

  const WRONG: [string, unknown][] = [
    ['no record', 'irv-wanted'],
    ['nothing', null],
    ['another key', { key: 'irv-other', value: WANTED }],
    ['a text for a value', { key: RELAY_KEYS.wanted, value: 'now' }],
    ['a list for a value', { key: RELAY_KEYS.wanted, value: [WANTED] }],
    ['a value of no version', { key: RELAY_KEYS.wanted, value: { at: 1 } }],
    ['content that is no list', { content: WANTED }],
    ['content with a wrong entry', { content: [null, ['irv-other', WANTED], [RELAY_KEYS.wanted]] }],
  ]

  it.each(WRONG)('drops %s from the port', async (_name, message) => {
    const store = portStore('page')
    const wire = channel()
    const listener = heard(store, RELAY_KEYS.wanted)
    const other = heard(store, 'irv-other')
    store.connect(wire.port2)
    wire.port1.postMessage(message)
    await passed(wire.port1, wire.port2)
    expect(listener).not.toHaveBeenCalled()
    expect(other).not.toHaveBeenCalled()
  })

  it('takes a value of another version, so the relay refuses it by name', async () => {
    const { showdown, page, wire } = connected()
    page.set(RELAY_KEYS.wanted, { version: 2, at: 1 })
    await settled(wire)
    expect(showdown.get(RELAY_KEYS.wanted)).toEqual({ version: 2, at: 1 })
  })
})

describe('the add-on’s two halves over a port', () => {
  it('plays a join, a battle, one choice, its answer and the leave', async () => {
    const { showdown, page, wire } = connected()
    const clock = new FakeClock()
    const window = new FakeWindow()
    const { client, sent } = fakeClient()
    window.app = client
    startShowdownHalf(window, showdown, clock, 'first')
    const addon = addonOf(page, clock.now)
    const changed = vi.fn()
    addon.onChange(changed)

    client.receive(inRoom(JOIN))
    client.receive(inRoom(MOVE))
    await settled(wire)
    expect(addon.battle()).toBeUndefined()

    addon.join()
    await settled(wire)
    expect(addon.battle()?.messages).toEqual([JOIN, MOVE])
    client.receive(inRoom(TURN))
    await settled(wire)
    expect(addon.battle()?.messages).toEqual([JOIN, MOVE, TURN])
    expect(changed).toHaveBeenCalled()

    const press = addon.choose('move 1|7')
    await settled(wire)
    expect(sent.map(({ args }) => args)).toEqual([['/choose move 1|7', ROOM]])
    expect(addon.sent()).toEqual({ version: RELAY_VERSION, press })

    addon.leave()
    await settled(wire)
    client.receive(inRoom(TURN))
    await settled(wire)
    for (const key of Object.values(RELAY_KEYS)) {
      expect(showdown.get(key)).toBeUndefined()
      expect(page.get(key)).toBeUndefined()
    }
  })
})
