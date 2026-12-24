// Two tabs of Showdown's own client in one battle (#196, R52a). Tab S1 finds a Gen 5 OU battle
// against the random player and picks its lead; our bare live page, tab P, joins it. The claim rule
// (src/live/claim.ts) says the tab that received the battle's last join writes the battle and sends
// the picks. The run counts each tab's `/choose` commands as the client's `send` gets them: one tab
// sends a press, then a second tab of the battle takes the claim and sends the next one alone, then
// it closes and the first takes the claim back. Four more scenes hold what a tab may lose (#230):
// a reload of the writing tab, its leave of the room, its last write at the close, and its
// connection. S1 forfeits and the page names the winner. It runs once per client, old and new,
// without the emulator. The ports are 5186, 5187 (the stand-in, unused here), 5191 and the client's
// 5192; the server runs from its own copy of the checkout, whose config the run checks by its hash.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { join } from 'node:path'

import { type Browser, expect, type Page, test } from '@playwright/test'

import { showdownSetup, showdownTab } from '../scripts/gen5-live-practice-driver.ts'
import type { LiveRoutes } from '../scripts/gen5-built.ts'
import { CLIENT_PATHS } from '../scripts/live-client.ts'
import { outputFaults } from '../scripts/live-client-outputs.ts'
import { unexpectedRefusals } from '../scripts/live-refused.ts'
import { buildLivePages, type Live, LIVE_FOLDERS, startLive } from '../scripts/live-serve.ts'
import { packedTeams } from '../scripts/live-teams.ts'
import { type BattleValue, RELAY_KEYS } from '../src/live/relay.ts'
import { SAID } from '../src/web/practice/live-said.ts'
import { chooses, countSends } from './live-send-counter.ts'
import { CLIENT_OBJECT, openTabs, type Tabs } from './live-tabs.ts'

const PORTS = { page: 5186, standIn: 5187, showdown: 5191, client: 5192 }
const PAGE = `http://127.0.0.1:${String(PORTS.page)}`
const CHECKOUT_CONFIG = join(import.meta.dirname, '..', '.cache', 'showdown', 'server', 'config')
const ENABLED = '#picks button:not([disabled])'
/** The two clients of the run. */
type Client = keyof typeof CLIENT_OBJECT

const NAME = 'Practice Player'
const OFFLINE = 'Your Showdown tab is offline. Reconnect there, then pick again.'
const REASONS = new Set(Object.values(SAID.reasons).filter((said) => said !== SAID.reasons.wait))

test.skip(
  !existsSync(join(CHECKOUT_CONFIG, '..', 'dist')) || outputFaults(CLIENT_PATHS.client).length > 0,
  'no local Showdown server or client: node scripts/live-server.ts --fetch, then node scripts/live-client.ts --fetch',
)

let live: Live
let pages: Server
let script = ''
let configBefore = ''

const configHash = (): string => {
  const file = join(CHECKOUT_CONFIG, 'config.js')
  return existsSync(file) ? createHash('sha256').update(readFileSync(file)).digest('hex') : 'none'
}

const listen = (routes: LiveRoutes) =>
  new Promise<Server>((resolve, reject) => {
    const server = createServer((request, response) => {
      if (!routes(request, response)) response.writeHead(404).end()
    })
    server.once('error', reject)
    server.listen(PORTS.page, '127.0.0.1', () => {
      resolve(server)
    })
  })

test.beforeAll(async () => {
  test.setTimeout(240_000)
  configBefore = configHash()
  await buildLivePages(LIVE_FOLDERS.e2e)
  live = await startLive({ host: false, ports: PORTS, seed: 5, folder: LIVE_FOLDERS.e2e })
  pages = await listen(live.routes)
  script = await (await fetch(`${PAGE}/live/addon.user.js`)).text()
})

test.afterAll(async () => {
  pages.closeAllConnections()
  await new Promise((resolve) => pages.close(resolve))
  await live.stop()
  const configAfter = configHash()
  process.stdout.write(
    `live-client-tabs: checkout config ${configBefore} before, ${configAfter} after\n`,
  )
  expect(configAfter, 'the fetched checkout’s config').toBe(configBefore)
})

/** The client's `send` and connection, as the tabs' windows offer them to `evaluate`. */
interface Sender {
  send(text: string, room: string): void
  /** The old client's socket. */
  socket?: { close(): void }
  /** The new client's connection; `disconnect` is what its own "work offline" calls. */
  connection?: { disconnect(): void }
}

/** The claim's tab ID in the stored battle, or none. */
const claimTab = (tabs: Tabs): string | undefined =>
  (tabs.store.get(RELAY_KEYS.battle) as BattleValue | undefined)?.claim?.tab

/** The battle's writes from the last one of a closed tab on, as its state and its claim's tab. */
function sinceClosed(tabs: Tabs): string[] {
  const battles = tabs.writes
    .filter(({ key, deleted }) => key === RELAY_KEYS.battle && !deleted)
    .map(({ value }) => {
      const { state, claim } = value as BattleValue
      return `${state} ${String(claim?.tab)}`
    })
  return battles.slice(battles.findLastIndex((each) => each.startsWith('closed ')))
}

/** Our page: "Join my battle", then the first request's buttons. */
async function joinBattle(tabs: Tabs): Promise<Page> {
  const p = await tabs.open(`${PAGE}/live/text.html`)
  await p.locator('#join:not([disabled])').click()
  await p.locator(ENABLED).first().waitFor({ timeout: 30_000 })
  return p
}

/** One press in the game's menu: the first button that gives a choice rather than a reason. */
async function pick(p: Page): Promise<void> {
  await p.locator(ENABLED).first().waitFor({ timeout: 60_000 })
  const buttons = p.locator('#picks button')
  const count = await buttons.count()
  for (let at = 0; at < count; at += 1) {
    await buttons.nth(at).click()
    if (!REASONS.has((await p.locator('#answer').textContent()) ?? '')) return
  }
  throw new Error(`none of ${String(count)} buttons gave a choice`)
}

/** A press, then the tab `by` sends one more `/choose` than before and the tab `not` none. */
async function pressFrom(p: Page, room: string, by: Page, not?: Page): Promise<void> {
  const count = async (tab: Page) => (await chooses(tab, room)).length
  const [before, other] = [await count(by), not === undefined ? 0 : await count(not)]
  await pick(p)
  await expect.poll(() => count(by)).toBe(before + 1)
  if (not !== undefined) expect(await count(not), 'the other tab’s sends').toBe(other)
}

/** The battle's start for `client`: tab S1 in its battle, our page joined. */
async function begin(browser: Browser, client: Client) {
  const setup = showdownSetup(client, PAGE, `ws://127.0.0.1:${String(PORTS.page)}/`)
  const tabs = await openTabs(browser, script, setup.origins, { sockets: setup.sockets })
  await countSends(tabs.context, client)
  const [team] = packedTeams()
  if (team === undefined) throw new Error('no sample team')
  const showdown = showdownTab(client, setup.origin, team)
  const { s: s1, room } = await showdown.findBattle(tabs, '')
  return { tabs, showdown, s1, room, p: await joinBattle(tabs) }
}

/** Sends `command` through the client of `tab`, as a player types it. */
const typed = (tab: Page, client: Client, command: string, room: string) =>
  tab.evaluate(
    ([name, text, at]) => {
      const object = (globalThis as unknown as Record<string, Sender | undefined>)[name]
      object?.send(text, at)
    },
    [CLIENT_OBJECT[client], command, room] as const,
  )

const forfeit = (tab: Page, client: Client, room: string) => typed(tab, client, '/forfeit', room)

/** Cuts the client of `tab` off from Showdown, for good until the tab reloads. */
const disconnect = (tab: Page, client: Client) =>
  tab.evaluate((name) => {
    const object = (globalThis as unknown as Record<string, Sender | undefined>)[name]
    if (object?.connection !== undefined) object.connection.disconnect()
    else object?.socket?.close()
  }, CLIENT_OBJECT[client])

/** Ends a test's battle through `tab` and closes its context. The server joins the player's name to
 * a battle it left, so the next test starts clean. */
async function endBattle(tabs: Tabs, tab: Page, client: Client, room: string): Promise<void> {
  await forfeit(tab, client, room)
  // The client says so once it has shown the turn's animations, which can take longer than 5 s.
  await expect(tab.getByText('Practice Foe won the battle!').first()).toBeVisible({
    timeout: 60_000,
  })
  await tabs.context.close()
}

/** A second tab of the battle, once it holds the claim, and the claim's tab before and after. */
async function secondTab({ tabs, showdown, room }: Awaited<ReturnType<typeof begin>>) {
  await expect.poll(() => claimTab(tabs)).toBeDefined()
  const first = claimTab(tabs)
  const s2 = await showdown.reopen(tabs, room, NAME)
  await expect.poll(() => claimTab(tabs)).not.toBe(first)
  return { s2, first, held: claimTab(tabs) }
}

for (const client of ['old', 'new'] as const) {
  test(`a second tab takes the claim in the ${client} client`, async ({ browser }) => {
    test.setTimeout(420_000)
    const { tabs, showdown, s1, room, p } = await begin(browser, client)
    await test.step('the first tab sends the first press', async () => {
      const before = (await chooses(s1, room)).length
      await pick(p)
      await expect.poll(async () => (await chooses(s1, room)).length).toBe(before + 1)
      await expect.poll(() => claimTab(tabs)).toBeDefined()
    })
    const first = claimTab(tabs)
    const s2 =
      await test.step('a second tab of the battle takes the claim with its join', async () => {
        const second = await showdown.reopen(tabs, room, NAME)
        await expect.poll(() => claimTab(tabs)).not.toBe(first)
        expect(await showdown.name(second), 'the name the cookie gives back').toBe(NAME)
        return second
      })
    const second = claimTab(tabs)
    await test.step('the second tab sends the next press, the first none', () =>
      pressFrom(p, room, s2, s1))
    await test.step('the second tab forfeits and the page names the winner', async () => {
      await forfeit(s2, client, room)
      await expect(p.locator('#sentence')).toHaveText(SAID.won('Practice Foe'), { timeout: 60_000 })
    })
    await test.step('connects to nothing off the machine', () => {
      expect(unexpectedRefusals(live.showdown.refused())).toEqual([])
      expect(tabs.aborted).toEqual([])
      expect(tabs.errors).toEqual([])
    })
    process.stdout.write(
      `live-client-tabs: ${client} client, claim ${String(first)} then ${String(second)}, sends ${String((await chooses(s1, room)).length)} from the first tab and ${String((await chooses(s2, room)).length)} from the second\n`,
    )
    await tabs.context.close()
  })

  // The claim holder closes while a menu is open. The first tab is still in the battle and takes
  // over with no message of its own client: the page leaves SAID.closed, a button opens, and the
  // next press goes through the first tab (the finding of 12.12.2026, fixed by #193).
  test(`the first tab takes over when the second closes in the ${client} client`, async ({
    browser,
  }) => {
    test.setTimeout(240_000)
    const battle = await begin(browser, client)
    const { tabs, showdown, s1, room, p } = battle
    try {
      const { s2, first, held } = await secondTab(battle)
      await showdown.close(s2)
      await expect.poll(() => claimTab(tabs), { timeout: 20_000 }).toBe(first)
      expect(sinceClosed(tabs).slice(0, 2)).toEqual([
        `closed ${String(held)}`,
        `playing ${String(first)}`,
      ])
      await expect(p.locator(ENABLED).first()).toBeVisible({ timeout: 20_000 })
      await expect(p.locator('#sentence')).not.toHaveText(SAID.closed)
      await pressFrom(p, room, s1)
      await expect(p.locator('#sentence')).not.toHaveText(SAID.closed)
      expect(tabs.errors).toEqual([])
    } finally {
      await endBattle(tabs, s1, client, room)
    }
  })

  // The writing tab leaves the battle's room and stays open: it says so once, the first tab takes
  // over and sends the next pick, and the two do not write over each other (#230).
  test(`plays on when the writing tab leaves the battle in the ${client} client`, async ({
    browser,
  }) => {
    test.setTimeout(240_000)
    const battle = await begin(browser, client)
    const { tabs, s1, room, p } = battle
    try {
      const { s2, first, held } = await secondTab(battle)
      await typed(s2, client, `/leave ${room}`, '')
      await expect.poll(() => claimTab(tabs), { timeout: 20_000 }).toBe(first)
      await pressFrom(p, room, s1, s2)
      const gone = tabs.writes.filter(
        ({ key, value }) =>
          key === RELAY_KEYS.battle && (value as BattleValue | undefined)?.state === 'gone',
      )
      expect(gone.map(({ value }) => (value as BattleValue).claim?.tab)).toEqual([held])
      expect(tabs.errors).toEqual([])
    } finally {
      await endBattle(tabs, s1, client, room)
    }
  })

  // The writing tab reloads with the other one open: the first writes meanwhile, and the reloaded
  // tab takes the claim back with its join and sends the next pick alone.
  test(`plays on when the writing tab reloads in the ${client} client`, async ({ browser }) => {
    test.setTimeout(240_000)
    const battle = await begin(browser, client)
    const { tabs, showdown, s1, room, p } = battle
    try {
      const { s2, first, held } = await secondTab(battle)
      await showdown.reload(tabs, s2)
      await expect
        .poll(() => [first, held].includes(claimTab(tabs)), { timeout: 20_000 })
        .toBe(false)
      await pressFrom(p, room, s2, s1)
      expect(tabs.errors).toEqual([])
    } finally {
      await endBattle(tabs, s1, client, room)
    }
  })

  // The script manager loses the closing tab's last write: the browser frees that tab's lock all
  // the same, so the first tab takes over and sends the next pick.
  test(`takes over when the closing tab's last write is lost in the ${client} client`, async ({
    browser,
  }) => {
    test.setTimeout(240_000)
    const battle = await begin(browser, client)
    const { tabs, showdown, s1, room, p } = battle
    try {
      const { s2, first, held } = await secondTab(battle)
      tabs.loseWrites(s2)
      await showdown.close(s2)
      await expect.poll(() => claimTab(tabs), { timeout: 20_000 }).toBe(first)
      expect(sinceClosed(tabs)).not.toContain(`closed ${String(held)}`)
      await pressFrom(p, room, s1)
      expect(tabs.errors).toEqual([])
    } finally {
      await endBattle(tabs, s1, client, room)
    }
  })

  // The Showdown tab loses its connection: the pick stays in the game, the page says why, and the
  // pick after the reconnect goes out once.
  test(`refuses a pick while the tab is offline in the ${client} client`, async ({ browser }) => {
    test.setTimeout(240_000)
    const { tabs, showdown, s1, room, p } = await begin(browser, client)
    try {
      await expect.poll(() => claimTab(tabs)).toBeDefined()
      const first = claimTab(tabs)
      const before = await chooses(s1, room)
      await disconnect(s1, client)
      await pick(p)
      await expect(p.locator('#answer')).toHaveText(OFFLINE)
      expect(await chooses(s1, room)).toEqual(before)
      await expect(p.locator(ENABLED).first()).toBeVisible()
      await showdown.reload(tabs, s1)
      await expect.poll(() => claimTab(tabs), { timeout: 20_000 }).not.toBe(first)
      await pressFrom(p, room, s1)
      expect(tabs.errors).toEqual([])
    } finally {
      await endBattle(tabs, s1, client, room)
    }
  })
}
