import { describe, expect, it } from 'vitest'

import type { Addon } from '../addon/page'
import { anotherTab, inRoom, JOIN, liveTabs, MOVE, ROOM, sharedLocks } from '../addon/testing'
import { joinGame } from './join'

// The add-on is installed once and the page changes with each visit, so an add-on and a page of
// different builds meet. The values below are literals of the shapes that shipped before #230, on
// purpose: they must not follow a change of the relay's module.

/** The choices the first shipped add-on let through: no Tera and no double. */
const FIRST_RULE = /^(?:move [1-4]|switch [1-6])\|(\d+)$/

/** An add-on from before #230 in our page: the battle its Showdown tab wrote, and its answer to a
 * choice by `rule`. */
function olderAddon(rule: RegExp) {
  const battle = {
    version: 1 as const,
    room: ROOM,
    messages: [JOIN, MOVE],
    state: 'playing' as const,
    claim: { tab: 'k3j9', joined: 1_800_000_000_000, press: 1_799_999_999_000 },
  }
  const commands: string[] = []
  let sent: ReturnType<Addon['sent']>
  let listener = (): void => undefined
  const addon: Addon = {
    version: 1,
    join: () => undefined,
    battle: () => battle,
    sent: () => sent,
    choose: (choice) => {
      const taken = rule.test(choice)
      if (taken) commands.push(`/choose ${choice}`)
      sent = { version: 1, press: 1, ...(taken ? {} : { refused: 'kind' as const }) }
      return 1
    },
    onChange: (each) => {
      listener = each
    },
    leave: () => undefined,
  }
  const tell = () => {
    listener()
  }
  return { addon, commands, tell }
}

function pageWith(addon: Addon) {
  const lines: string[] = []
  const answers: (string | undefined)[] = []
  const fed: string[] = []
  const page = joinGame({
    addon,
    live: {
      receive: (_room, text) => fed.push(text),
      rejoin: () => undefined,
      answered: (_press, refusal) => answers.push(refusal),
      own: () => undefined,
    },
    say: (line) => lines.push(line),
    wait: () => undefined,
  })
  return { page, fed, answers, line: () => lines.at(-1) }
}

describe('this page with an add-on from before #230', () => {
  it('plays the battle and sends the pick', () => {
    const { addon, commands, tell } = olderAddon(FIRST_RULE)
    const { page, fed, answers, line } = pageWith(addon)
    tell()
    expect(fed).toEqual([JOIN, MOVE])
    page.chose({ press: 1, choice: 'move 1|7' })
    expect(commands).toEqual(['/choose move 1|7'])
    expect(answers).toEqual([undefined])
    expect(line()).toBe('')
  })

  // Scene: the player terastallizes, or plays a double, with the first add-on still installed.
  it.each(['move 1 terastallize|7', 'move 1 1, move 2 2|7'])(
    'asks for a new install when the first add-on refuses %s',
    (choice) => {
      const { addon, commands } = olderAddon(FIRST_RULE)
      const { page, answers, line } = pageWith(addon)
      page.chose({ press: 1, choice })
      expect(commands).toEqual([])
      expect(answers).toEqual(['kind'])
      expect(line()).toBe('This page and your add-on differ. Install the add-on again.')
    },
  )

  it('has a rule in the first add-on that takes a plain move and a plain switch', () => {
    expect(['move 4|7', 'switch 6|12'].every((choice) => FIRST_RULE.test(choice))).toBe(true)
  })
})

/** The states a page from before #230 knows. */
const SHIPPED_STATES = ['playing', 'reload', 'gone', 'closed', 'unknown-client']

describe('this add-on with a page from before #230', () => {
  /** The Showdown tab with a lock, joined by the values an older page writes. */
  async function joined() {
    const tabs = liveTabs()
    const tab = anotherTab(tabs, 'tab', { locks: sharedLocks().tab() })
    tab.receive(inRoom(JOIN), inRoom(MOVE))
    const store = tabs.shared.tab()
    const at = tabs.clock.now()
    store.set('irv-wanted', { version: 1, at })
    await new Promise((resolve) => setTimeout(resolve))
    const choose = (press: number, choice: string) => {
      store.set('irv-choice', { version: 1, room: ROOM, press, choice })
      return store.get('irv-sent')
    }
    return { tab, store, at, choose }
  }

  it('writes a battle the page reads and sends its pick', async () => {
    const { tab, store, at, choose } = await joined()
    expect(store.get('irv-battle')).toMatchObject({
      version: 1,
      room: ROOM,
      messages: [JOIN, MOVE],
      state: 'playing',
      claim: { tab: 'tab', joined: at, press: at },
    })
    expect(choose(1, 'move 1|7')).toEqual({ version: 1, press: 1 })
    expect(tab.sent.map(({ args }) => args)).toEqual([['/choose move 1|7', ROOM]])
    tab.window.fire('pagehide')
    expect(SHIPPED_STATES).toContain((store.get('irv-battle') as { state: string }).state)
  })

  // Scene: the older page has no sentence for `offline`; it opens its menu again for every refusal
  // but `late`, so the player picks once more.
  it('answers a pick while offline in a shape that opens the page’s menu again', async () => {
    const { tab, choose } = await joined()
    Object.assign(tab.client, { isDisconnected: true })
    const answer = choose(1, 'move 1|7')
    expect(answer).toEqual({ version: 1, press: 1, refused: 'offline' })
    Object.assign(tab.client, { isDisconnected: false })
    expect(choose(2, 'move 1|7')).toEqual({ version: 1, press: 2 })
    expect(tab.sent).toHaveLength(1)
  })
})
