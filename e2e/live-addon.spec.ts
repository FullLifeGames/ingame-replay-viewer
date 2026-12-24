// The live add-on in two Chromium tabs (#178): the built user script runs in our stand-in for each
// of Showdown's clients and in our live page, on two origins, through the script manager's
// stand-in (e2e/live-tabs.ts). A battle travels from the Showdown tab to our page, a choice back.
// Runs without the dump; no request leaves the two origins.
import { expect, type Page, test } from '@playwright/test'

import { addonHeader, bundleAddon } from '../scripts/live-addon.ts'
import { type BattleValue, RELAY_KEYS, RELAY_VERSION } from '../src/live/relay.ts'
import { inRoom, JOIN, MOVE, OTHER, ROOM, TURN } from '../src/web/addon/testing.ts'
import {
  CLIENT_OBJECT,
  type ClientKind,
  openTabs,
  startTabServers,
  type Tabs,
} from './live-tabs.ts'

/** What the tabs' windows offer to `page.evaluate`; the e2e compiles without the DOM types. */
interface Records {
  received: string[]
  sent: [string, string][]
  own: unknown
}
type StandInScope = { standIn: Records; irvStoreFull?: boolean } & Record<
  string,
  { receive(text: string): void } | undefined
>
interface AddonScope {
  irvAddon?: {
    join(): void
    battle(): unknown
    sent(): unknown
    choose(choice: string): number
  }
  crossOriginIsolated: boolean
}

let servers: Awaited<ReturnType<typeof startTabServers>>
let script = ''

test.beforeAll(async () => {
  servers = await startTabServers()
  const { code } = await bundleAddon()
  const header = addonHeader({
    pageOrigin: servers.page,
    practiceOrigin: servers.showdown,
    showdown: false,
    builtAt: Date.now(),
  })
  script = header + code
})

test.afterAll(async () => {
  await servers.close()
})

/** The Showdown tab with the client `kind` at `path`, once the add-on has hooked it. */
async function showdownTab(
  tabs: Tabs,
  kind: Exclude<ClientKind, 'none'>,
  path = `/${ROOM}`,
): Promise<Page> {
  const tab = await tabs.open(`${servers.showdown}${path}?client=${kind}`)
  await tab.waitForFunction((name) => {
    const scope = globalThis as unknown as StandInScope
    return scope[name] !== undefined && scope[name].receive !== scope.standIn.own
  }, CLIENT_OBJECT[kind])
  return tab
}

/** Hands `texts` to the client's `receive`, through its object, as the client does. */
async function receive(tab: Page, kind: Exclude<ClientKind, 'none'>, ...texts: string[]) {
  await tab.evaluate(
    ([name, all]) => {
      for (const text of all) (globalThis as unknown as StandInScope)[name]?.receive(text)
    },
    [CLIENT_OBJECT[kind], texts] as const,
  )
}

const records = (tab: Page) => tab.evaluate(() => (globalThis as unknown as StandInScope).standIn)

/** Our live page, once the add-on offers its API there. */
async function pageTab(tabs: Tabs): Promise<Page> {
  const tab = await tabs.open(`${servers.page}/live/`)
  await tab.waitForFunction(() => (globalThis as unknown as AddonScope).irvAddon !== undefined)
  return tab
}

const join = (tab: Page) =>
  tab.evaluate(() => (globalThis as unknown as AddonScope).irvAddon?.join())
const battle = (tab: Page) =>
  tab.evaluate(() => (globalThis as unknown as AddonScope).irvAddon?.battle())
const sent = (tab: Page) =>
  tab.evaluate(() => (globalThis as unknown as AddonScope).irvAddon?.sent())
const choose = (tab: Page, choice: string) =>
  tab.evaluate((each) => (globalThis as unknown as AddonScope).irvAddon?.choose(each), choice)

let tabs: Tabs

test.beforeEach(async ({ browser }) => {
  tabs = await openTabs(browser, script, [servers.showdown, servers.page])
})

test.afterEach(async () => {
  expect(tabs.aborted).toEqual([])
  expect(tabs.errors).toEqual([])
  await tabs.context.close()
})

for (const kind of ['old', 'new'] as const) {
  test(`passes a battle and a choice between two origins (${kind} client)`, async () => {
    const showdown = await showdownTab(tabs, kind)
    await receive(showdown, kind, inRoom(JOIN), inRoom(MOVE))
    const page = await pageTab(tabs)
    await join(page)
    await expect.poll(() => battle(page)).toMatchObject({ room: ROOM, messages: [JOIN, MOVE] })
    const press = await choose(page, 'move 1|7')
    await expect.poll(() => sent(page)).toEqual({ version: RELAY_VERSION, press })
    expect((await records(showdown)).sent).toEqual([['/choose move 1|7', ROOM]])
  })

  // Scene: two Showdown tabs of the battle; the one that holds it closes, and the script manager
  // loses its last write. The browser frees its lock, and the other tab writes and sends once.
  test(`takes over from a tab whose last write was lost (${kind} client)`, async () => {
    const first = await showdownTab(tabs, kind)
    await receive(first, kind, inRoom(JOIN), inRoom(MOVE))
    const page = await pageTab(tabs)
    await join(page)
    const claim = () => (tabs.store.get(RELAY_KEYS.battle) as BattleValue | undefined)?.claim
    await expect.poll(() => claim()?.locked).toBe(true)
    const own = claim()?.tab
    const second = await showdownTab(tabs, kind)
    await receive(second, kind, inRoom(JOIN), inRoom(MOVE))
    await expect.poll(() => claim()?.tab !== own && claim()?.locked).toBe(true)
    tabs.loseWrites(second)
    await second.close()
    await expect.poll(() => claim()?.tab).toBe(own)
    const press = await choose(page, 'move 1|7')
    await expect.poll(() => sent(page)).toEqual({ version: RELAY_VERSION, press })
    expect((await records(first)).sent).toEqual([['/choose move 1|7', ROOM]])
  })

  // Scene: the player pressed Join, then sits on Showdown's home page: the lobby chats, a friend
  // writes, the player watches a battle, and their own battle opens with no reload.
  test(`follows the player’s battle on the home page with no reload (${kind} client)`, async () => {
    const showdown = await showdownTab(tabs, kind, '/')
    const page = await pageTab(tabs)
    await join(page)
    const outside = [
      '>lobby\n|c| Carol|lobby words',
      '|pm| Carol| Alice|secret words',
      inRoom(JOIN, OTHER),
      inRoom(TURN, OTHER),
    ]
    await receive(showdown, kind, ...outside, inRoom(JOIN), inRoom(MOVE))
    await expect.poll(() => battle(page)).toMatchObject({ room: ROOM, messages: [JOIN, MOVE] })
    expect(JSON.stringify(tabs.writes)).not.toMatch(/secret|lobby words|1000000002/)
    const press = await choose(page, 'move 1|7')
    await expect.poll(() => sent(page)).toEqual({ version: RELAY_VERSION, press })
    expect((await records(showdown)).sent).toEqual([['/choose move 1|7', ROOM]])
  })

  test(`keeps another room’s text in the tab (${kind} client)`, async () => {
    const showdown = await showdownTab(tabs, kind)
    await receive(showdown, kind, inRoom(JOIN), inRoom(MOVE))
    const page = await pageTab(tabs)
    await join(page)
    const others = [
      '|pm| Carol| Alice|secret words',
      '>lobby\n|c| Carol|lobby words',
      inRoom('|c| Carol|other battle words', 'battle-gen5ou-1000000002'),
    ]
    await receive(showdown, kind, ...others, inRoom(TURN))
    await expect.poll(() => battle(page)).toMatchObject({ messages: [JOIN, MOVE, TURN] })
    expect((await records(showdown)).received).toHaveLength(6)
    expect(JSON.stringify([...tabs.store])).not.toMatch(
      /secret|lobby words|other battle|1000000002/,
    )
  })

  test(`gives every text to the client’s own receive, also when ours fails (${kind} client)`, async () => {
    const showdown = await showdownTab(tabs, kind)
    await receive(showdown, kind, inRoom(JOIN), inRoom(MOVE))
    const page = await pageTab(tabs)
    await join(page)
    await expect.poll(() => battle(page)).toMatchObject({ messages: [JOIN, MOVE] })
    await showdown.evaluate(() => {
      ;(globalThis as unknown as StandInScope).irvStoreFull = true
    })
    await receive(showdown, kind, inRoom('|request|x'))
    await showdown.evaluate(() => {
      ;(globalThis as unknown as StandInScope).irvStoreFull = false
    })
    await receive(showdown, kind, inRoom(TURN))
    expect((await records(showdown)).received).toEqual([
      inRoom(JOIN),
      inRoom(MOVE),
      inRoom('|request|x'),
      inRoom(TURN),
    ])
    await expect
      .poll(() => battle(page))
      .toMatchObject({ messages: [JOIN, MOVE, '|request|x', TURN] })
  })

  test(`goes on after a reload of the Showdown tab (${kind} client)`, async () => {
    const showdown = await showdownTab(tabs, kind)
    await receive(showdown, kind, inRoom(JOIN), inRoom(MOVE))
    const page = await pageTab(tabs)
    await join(page)
    await choose(page, 'move 1|7')
    await expect.poll(() => sent(page)).toMatchObject({ press: 1 })
    await tabs.reload(showdown)
    await showdown.waitForFunction((name) => {
      const scope = globalThis as unknown as StandInScope
      return scope[name] !== undefined && scope[name].receive !== scope.standIn.own
    }, CLIENT_OBJECT[kind])
    const again = `${JOIN}\n${TURN}`
    await receive(showdown, kind, inRoom(again), inRoom(MOVE))
    await expect
      .poll(() => battle(page))
      .toMatchObject({ messages: [again, MOVE], state: 'playing' })
    const press = await choose(page, 'move 2|7')
    await expect.poll(() => sent(page)).toEqual({ version: RELAY_VERSION, press })
    expect((await records(showdown)).sent).toEqual([['/choose move 2|7', ROOM]])
  })

  // Scene: the player closes the battle's room and opens it again in the same tab, then picks.
  test(`plays on after the tab leaves its battle and opens it again (${kind} client)`, async () => {
    const showdown = await showdownTab(tabs, kind)
    await receive(showdown, kind, inRoom(JOIN), inRoom(MOVE))
    const page = await pageTab(tabs)
    await join(page)
    // A tab that left its battle takes no press, so the press comes to it before the room closes.
    await expect
      .poll(() => battle(page))
      .toMatchObject({ state: 'playing', messages: [JOIN, MOVE] })
    await receive(showdown, kind, inRoom('|deinit'))
    await expect.poll(() => battle(page)).toMatchObject({ state: 'gone' })
    await receive(showdown, kind, inRoom(JOIN), inRoom(MOVE))
    await expect.poll(() => battle(page)).toMatchObject({ state: 'playing', room: ROOM })
    const press = await choose(page, 'move 1|7')
    await expect.poll(() => sent(page)).toEqual({ version: RELAY_VERSION, press })
    expect((await records(showdown)).sent).toEqual([['/choose move 1|7', ROOM]])
  })

  test(`runs with our pages’ isolation (${kind} client)`, async () => {
    const showdown = await showdownTab(tabs, kind)
    const page = await pageTab(tabs)
    for (const tab of [showdown, page]) {
      expect(
        await tab.evaluate(() => (globalThis as unknown as AddonScope).crossOriginIsolated),
      ).toBe(true)
    }
  })
}

// The tabs' fake clocks need not agree to the ms. The press comes first, so the Showdown tab, 10 s
// later on its clock, never reads it as a press from the future.
test('says when it finds no client', async () => {
  const page = await pageTab(tabs)
  await join(page)
  await tabs.context.clock.install()
  await tabs.open(`${servers.showdown}/${ROOM}?client=none`)
  expect(tabs.store.has(RELAY_KEYS.battle)).toBe(false)
  await tabs.context.clock.runFor(10_000)
  await expect
    .poll(() => battle(page))
    .toMatchObject({
      version: RELAY_VERSION,
      messages: [],
      state: 'unknown-client',
      claim: { joined: 0 },
    })
})

test('leaves the two origins never', async () => {
  const showdown = await showdownTab(tabs, 'old')
  await receive(showdown, 'old', inRoom(JOIN), inRoom(MOVE))
  const page = await pageTab(tabs)
  await join(page)
  await choose(page, 'move 1|7')
  await expect.poll(() => sent(page)).toMatchObject({ press: 1 })
  expect(tabs.aborted).toEqual([])
  expect([...tabs.store.keys()].sort()).toEqual(Object.values(RELAY_KEYS).sort())
  // The guard itself: a request to another address is aborted and listed.
  await page.evaluate(() => fetch('http://192.0.2.10/').catch(() => undefined))
  expect(tabs.aborted).toEqual(['http://192.0.2.10/'])
  tabs.aborted.length = 0
})
