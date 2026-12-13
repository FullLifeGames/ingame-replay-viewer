// The practice battle in Chromium (#178): the local Showdown server on loopback with its random
// player, our stand-in for Showdown's client and our bare live page, with the built user script in
// both tabs through the script manager's stand-in (e2e/live-tabs.ts). Tab S, at `/` with one of
// the two clients, picks a sample team, finds a Gen 5 OU battle and picks the lead at Team Preview,
// with no reload (ADR 0011); tab P joins it and plays it to its end with seeded presses. The battle
// runs once per client. The pages build into a folder of the
// e2e's own, and the server on its port runs from its own copy of the checkout, so the fetched
// checkout's config stays as it was (checked by its hash). The guard (scripts/live-guard.ts) sits
// in every server process and in this one; the browser reaches the two origins and the stand-in's
// own socket alone.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'

import type { LiveRoutes } from '../scripts/gen5-built.ts'
import { seededRandom } from '../scripts/live-opponent.ts'
import { refusedHost, unexpectedRefusals } from '../scripts/live-refused.ts'
import { buildLivePages, type Live, LIVE_FOLDERS, startLive } from '../scripts/live-serve.ts'
import { NO_BATTLE, receive } from '../src/live/battle.ts'
import {
  type BattleValue,
  type ChoiceValue,
  goesOn,
  RELAY_KEYS,
  type SentValue,
} from '../src/live/relay.ts'
import { PRACTICE_FORMAT } from '../src/web/practice/live-names.ts'
import { SAID } from '../src/web/practice/live-said.ts'
import { checkChat, type Frames, watch } from './live-practice-steps.ts'
import { CLIENT_OBJECT, openTabs, type Tabs, type Write } from './live-tabs.ts'

const PORTS = { page: 5186, standIn: 5187, showdown: 5191 }
const PAGE = `http://127.0.0.1:${String(PORTS.page)}`
const STAND_IN = `http://127.0.0.1:${String(PORTS.standIn)}`
const SOCKET = `ws://127.0.0.1:${String(PORTS.standIn)}/showdown/websocket`
const CHECKOUT = join(import.meta.dirname, '..', '.cache', 'showdown', 'server')
const SERVER_BUILD = join(CHECKOUT, 'dist')
const CHECKOUT_CONFIG = join(CHECKOUT, 'config', 'config.js')

const ENABLED = '#picks button:not([disabled])'
const ENDED = /won\.$|tie\.$/
const REASONS = new Set(Object.values(SAID.reasons).filter((said) => said !== SAID.reasons.wait))
/** A choice for a request long past: the battle's first request has the ID 1. */
const LATE = 'move 1|1'

/** The stand-in's two clients, as the player picks one in `#client`. */
type Client = keyof typeof CLIENT_OBJECT

/** What the tabs' windows offer to `evaluate`; the e2e compiles without the DOM types. */
interface Scope {
  irvAddon: { choose(choice: string): number }
}

/** The stand-in's client object, under its name in `CLIENT_OBJECT`. */
type ClientScope = Record<string, { send(text: string, room: string): void } | undefined>

interface Run {
  readonly tabs: Tabs
  readonly s: Page
  readonly p: Page
  readonly client: Client
  readonly room: string
  readonly frames: Frames
  /** Frames S sent up to its lead. */
  readonly joinedAt: number
}

test.skip(
  !existsSync(SERVER_BUILD),
  'no local Showdown server: node scripts/live-server.ts --fetch',
)

let live: Live
let pages: Server
let script = ''
let configBefore = ''

/** The fetched checkout's config, by its hash, and none when it is missing. */
const configHash = (): string =>
  existsSync(CHECKOUT_CONFIG)
    ? createHash('sha256').update(readFileSync(CHECKOUT_CONFIG)).digest('hex')
    : 'none'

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
    `live-practice: checkout config ${configBefore} before, ${configAfter} after\n`,
  )
  expect(configAfter, 'the fetched checkout’s config').toBe(configBefore)
})

/** The random player chats at the battle's first turn and every third turn after it. */
function chatter(): (frame: string) => void {
  const said = new Set<number>()
  return (frame) => {
    const [head = ''] = frame.split('\n', 1)
    if (!head.startsWith('>battle-')) return
    for (const [, turn] of frame.matchAll(/^\|turn\|(\d+)$/gm)) {
      const number = Number(turn)
      if ((number !== 1 && number % 3 !== 0) || said.has(number)) continue
      said.add(number)
      live.opponent.say(head.slice(1), `Good luck at turn ${String(number)}`)
    }
  }
}

/** The stand-in's client, chosen as the player does before a battle: a change reloads the tab at
 * `/`. */
async function pickClient(s: Page, client: Client): Promise<void> {
  const status = s.locator('#status')
  await expect(status).toContainText('You play as', { timeout: 30_000 })
  const select = s.locator('#client')
  if ((await select.inputValue()) !== client) {
    const loaded = s.waitForEvent('load')
    await select.selectOption(client)
    await loaded
    await expect(status).toContainText('You play as', { timeout: 30_000 })
  }
  await expect(select).toHaveValue(client)
}

/** Tab S at `/` with `client`: the first sample team, "Find a battle", the battle's address and
 * the lead at Team Preview, with no reload. */
async function findBattle(
  tabs: Tabs,
  frames: Frames,
  client: Client,
  team: string,
): Promise<Omit<Run, 'p'>> {
  const chat = chatter()
  const s = await tabs.open(`${STAND_IN}/`, (tab) => {
    watch(tab, frames, chat)
  })
  await pickClient(s, client)
  const status = s.locator('#status')
  await s.locator('#team').selectOption(team)
  await s.locator('#find').click()
  await expect(status).toContainText('Showdown checks both teams')
  await s.waitForURL(/\/battle-/, { timeout: 60_000 })
  await expect(status).toHaveText('Pick your lead.', { timeout: 30_000 })
  await s.locator('#leads button').first().click()
  await expect(status).toContainText('You are in your battle')
  await expect(s.locator('#leads')).toBeHidden()
  const room = new URL(s.url()).pathname.slice(1)
  const lead = `${room}|/choose team `
  await expect.poll(() => frames.sent.some((frame) => frame.startsWith(lead))).toBe(true)
  return { tabs, s, client, room, frames, joinedAt: frames.sent.length }
}

/** Tab P: our live page, "Join my battle", the first request's buttons. */
async function joinBattle(tabs: Tabs): Promise<Page> {
  const p = await tabs.open(`${PAGE}/live/text.html`)
  await p.locator('#join:not([disabled])').click()
  await p.locator(ENABLED).first().waitFor({ timeout: 30_000 })
  return p
}

/** Waits for the next request's buttons or the result; true while the battle goes on. */
async function settle(p: Page): Promise<boolean> {
  const ended = p.locator('#sentence', { hasText: ENDED })
  await p.locator(ENABLED).or(ended).first().waitFor({ timeout: 60_000 })
  return !(await ended.isVisible())
}

/** Presses the buttons in a seeded order until one gives a choice rather than a reason. */
async function pressRandom(p: Page, random: () => number): Promise<void> {
  const buttons = p.locator('#picks button')
  const count = await buttons.count()
  const order = Array.from({ length: count }, (_, at) => ({ at, key: random() }))
  for (const { at } of order.sort((a, b) => a.key - b.key)) {
    await buttons.nth(at).click()
    if (!REASONS.has((await p.locator('#answer').textContent()) ?? '')) return
  }
  throw new Error(`none of ${String(count)} buttons gave a choice`)
}

/** The log of the battle the add-on holds, as our page rebuilds it. */
const storedLog = (tabs: Tabs): string =>
  ((tabs.store.get(RELAY_KEYS.battle) as BattleValue | undefined)?.messages ?? []).reduce(
    receive,
    NO_BATTLE,
  ).log

async function reloadShowdown(run: Run): Promise<void> {
  const played = storedLog(run.tabs)
  await run.tabs.reload(run.s)
  await expect(run.s.locator('#status')).toContainText('You are in your battle', {
    timeout: 30_000,
  })
  await run.p.locator(ENABLED).first().waitFor({ timeout: 30_000 })
  expect(goesOn(played, storedLog(run.tabs))).toBe(true)
  await expect(run.p.locator('#sentence')).not.toHaveText(SAID.apart)
}

async function refuseLate(run: Run): Promise<void> {
  const { p, s, room, frames, client } = run
  const sentBefore = frames.sent.length
  await p.evaluate((choice) => (globalThis as unknown as Scope).irvAddon.choose(choice), LATE)
  await expect(p.locator('#answer')).toHaveText(SAID.refusals.late)
  expect(frames.sent.length).toBe(sentBefore)
  const receivedBefore = frames.received.length
  await s.evaluate(
    ([choice, at, name]) => {
      const object = (globalThis as unknown as ClientScope)[name]
      if (object === undefined) throw new Error(`no ${name} in the stand-in`)
      object.send(`/choose ${choice}`, at)
    },
    [LATE, room, CLIENT_OBJECT[client]] as const,
  )
  await expect
    .poll(() => frames.received.slice(receivedBefore).join('\n'))
    .toContain('|error|[Invalid choice] Sorry, too late')
  expect(frames.received.slice(receivedBefore).join('\n')).not.toMatch(/^\|turn\|/m)
  await expect(p.locator(ENABLED).first()).toBeVisible()
}

/** Plays from the first request to the result; returns the presses that gave a choice. */
async function playToEnd(run: Run, random: () => number): Promise<number> {
  let presses = 0
  while (await settle(run.p)) {
    expect(presses, 'presses before the battle ends').toBeLessThan(200)
    await pressRandom(run.p, random)
    presses += 1
    if (presses !== 3 || !(await settle(run.p))) continue
    await test.step('goes on after a reload of the Showdown tab', () => reloadShowdown(run))
    await test.step('refuses a late choice and says so', () => refuseLate(run))
  }
  return presses
}

/** The `/choose` frames S's socket ought to send: each choice its add-on did not refuse. */
function choicesOf(writes: readonly Write[], room: string): string[] {
  const values = (key: string) =>
    writes.filter((write) => write.key === key && !write.deleted).map(({ value }) => value)
  const refused = new Set(
    (values(RELAY_KEYS.sent) as SentValue[])
      .filter((sent) => sent.refused !== undefined)
      .map(({ press }) => press),
  )
  return (values(RELAY_KEYS.choice) as ChoiceValue[])
    .filter(({ press }) => !refused.has(press))
    .map(({ choice }) => `${room}|/choose ${choice}`)
}

function checkFrames(run: Run): void {
  const after = run.frames.sent.slice(run.joinedAt)
  const own = after.indexOf(`${run.room}|/choose ${LATE}`)
  expect(own, "S's own late choice").toBeGreaterThanOrEqual(0)
  after.splice(own, 1)
  const chosen = after.filter((frame) => frame.startsWith(`${run.room}|/choose `))
  expect(chosen).toEqual(choicesOf(run.tabs.writes, run.room))
  const others = after.filter((frame) => !chosen.includes(frame))
  expect(others).toHaveLength(2)
  expect(others[0]).toMatch(/^\|\/trn Practice \d{4},0,$/)
  expect(others[1]).toBe(`|/join ${run.room}`)
}

/** The stand-in's sample teams by their place: two of Gen 5 OU, two of Gen 9 OU (#194). */
const TEAM_AT = { gen5ou: '0', gen9ou: '2' } as const

const BATTLES = [
  ...(['old', 'new'] as const).map((client) => ({ client, format: 'gen5ou' as const })),
  { client: 'old' as const, format: 'gen9ou' as const },
]

for (const { client, format } of BATTLES) {
  const named = format === PRACTICE_FORMAT ? '' : `, ${format}`
  test(`plays a practice battle to its end through the add-on (${client} client${named})`, async ({
    browser,
  }) => {
    test.setTimeout(420_000)
    const tabs = await openTabs(browser, script, [PAGE, STAND_IN], { sockets: [SOCKET] })
    const frames: Frames = { sent: [], received: [] }
    const found = await findBattle(tabs, frames, client, TEAM_AT[format])
    const run: Run = { ...found, p: await joinBattle(tabs) }
    const presses = await test.step('plays a practice battle to its end', () =>
      playToEnd(run, seededRandom(11)))
    await expect(run.p.locator('#sentence')).toHaveText(ENDED)
    expect(run.room).toMatch(new RegExp(`^battle-${format}-\\d+$`))
    await test.step('sends each choice as one /choose and nothing else', () => {
      checkFrames(run)
    })
    const chatLines = await test.step('keeps the chat out of the battle’s log', () =>
      checkChat(frames))
    expect(chatLines, 'chat lines read').toBeGreaterThanOrEqual(2)
    await test.step('deletes the battle at the end', async () => {
      const left = () => Object.values(RELAY_KEYS).filter((key) => tabs.store.has(key))
      await expect.poll(left).toEqual([])
    })
    await test.step('connects to nothing off the machine', () => {
      expect(unexpectedRefusals(live.showdown.refused())).toEqual([])
      expect(tabs.aborted).toEqual([])
      expect(tabs.errors).toEqual([])
    })
    const turns = Math.max(
      ...frames.received.flatMap((f) =>
        [...f.matchAll(/^\|turn\|(\d+)$/gm)].map((m) => Number(m[1])),
      ),
    )
    const refused = live.showdown.refused().map(refusedHost)
    const { challengedAt = NaN, initAt = NaN } = frames
    const toInit = ((initAt - challengedAt) / 1000).toFixed(1)
    process.stdout.write(
      `live-practice: ${client} client, ${format}, ${toInit} s from the challenge to |init|, ${String(turns)} turns, ${String(presses)} presses, ${String(chatLines)} chat lines; refused ${JSON.stringify(refused)}\n`,
    )
    await tabs.context.close()
  })
}
