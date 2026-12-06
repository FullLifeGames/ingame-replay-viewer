// The practice battle in Chromium (#178): the local Showdown server on loopback with its random
// player, our stand-in for Showdown's client and our bare live page, with the built user script in
// both tabs through the script manager's stand-in (e2e/live-tabs.ts). Tab S picks a sample team,
// finds a Gen 5 OU battle, picks the lead at Team Preview and reloads, as a player does on Showdown;
// tab P joins it and plays it to its end with seeded presses. The pages build into a folder of the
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
import { buildLivePages, type Live, LIVE_FOLDERS, startLive } from '../scripts/live-serve.ts'
import { type LiveBattle, NO_BATTLE, receive } from '../src/live/battle.ts'
import { messageOf } from '../src/live/message.ts'
import {
  type BattleValue,
  type ChoiceValue,
  goesOn,
  RELAY_KEYS,
  type SentValue,
} from '../src/live/relay.ts'
import { PRACTICE_FORMAT } from '../src/web/practice/live-names.ts'
import { SAID } from '../src/web/practice/live-said.ts'
import { openTabs, type Tabs, type Write } from './live-tabs.ts'

const PORTS = { page: 5186, standIn: 5187, showdown: 5191 }
const PAGE = `http://127.0.0.1:${String(PORTS.page)}`
const STAND_IN = `http://127.0.0.1:${String(PORTS.standIn)}`
const SOCKET = `ws://127.0.0.1:${String(PORTS.standIn)}/showdown/websocket`
const CHECKOUT = join(import.meta.dirname, '..', '.cache', 'showdown', 'server')
const SERVER_BUILD = join(CHECKOUT, 'dist')
const CHECKOUT_CONFIG = join(CHECKOUT, 'config', 'config.js')

/** What the pinned server asks for off the machine, refused: the Tor exit list and the ladder. */
const REFUSED_HOSTS = new Set(['check.torproject.org', 'pokemonshowdown.com'])
const ENABLED = '#picks button:not([disabled])'
const ENDED = /won\.$|tie\.$/
const REASONS = new Set(Object.values(SAID.reasons).filter((said) => said !== SAID.reasons.wait))
/** A choice for a request long past: the battle's first request has the ID 1. */
const LATE = 'move 1|1'

/** What the tabs' windows offer to `evaluate`; the e2e compiles without the DOM types. */
interface Scope {
  irvAddon: { choose(choice: string): number }
  app: { send(text: string, room: string): void }
}

/** Tab S's socket frames over every load of the tab, and when the challenge and the battle's
 * start passed, in ms. */
interface Frames {
  sent: string[]
  received: string[]
  challengedAt?: number
  initAt?: number
}

interface Run {
  readonly tabs: Tabs
  readonly s: Page
  readonly p: Page
  readonly room: string
  readonly frames: Frames
  /** Frames S sent before its join. */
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

function watch(tab: Page, frames: Frames, onFrame: (frame: string) => void): void {
  tab.on('websocket', (socket) => {
    socket.on('framesent', ({ payload }) => {
      frames.sent.push(String(payload))
      if (String(payload).startsWith('|/challenge ')) frames.challengedAt ??= Date.now()
    })
    socket.on('framereceived', ({ payload }) => {
      frames.received.push(String(payload))
      if (/^\|init\|battle$/m.test(String(payload))) frames.initAt ??= Date.now()
      onFrame(String(payload))
    })
  })
}

/** Tab S at `/`: the first sample team, "Find a battle", the battle's address, the lead at Team
 * Preview, the reload a player makes. */
async function findBattle(tabs: Tabs, frames: Frames): Promise<Omit<Run, 'p'>> {
  const chat = chatter()
  const s = await tabs.open(`${STAND_IN}/`, (tab) => {
    watch(tab, frames, chat)
  })
  const status = s.locator('#status')
  await expect(status).toContainText('You play as', { timeout: 30_000 })
  await s.locator('#team').selectOption('0')
  await s.locator('#find').click()
  await expect(status).toContainText('Showdown checks both teams')
  await s.waitForURL(/\/battle-/, { timeout: 60_000 })
  await expect(status).toHaveText('Pick your lead.', { timeout: 30_000 })
  await s.locator('#leads button').first().click()
  await expect(status).toContainText('Reload this tab')
  await expect(s.locator('#leads')).toBeHidden()
  await tabs.reload(s)
  await expect(status).toContainText('You are in your battle', { timeout: 30_000 })
  const room = new URL(s.url()).pathname.slice(1)
  return { tabs, s, room, frames, joinedAt: frames.sent.length }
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
  const { p, s, room, frames } = run
  const sentBefore = frames.sent.length
  await p.evaluate((choice) => (globalThis as unknown as Scope).irvAddon.choose(choice), LATE)
  await expect(p.locator('#answer')).toHaveText(SAID.refusals.late)
  expect(frames.sent.length).toBe(sentBefore)
  const receivedBefore = frames.received.length
  await s.evaluate(
    ([choice, at]) => {
      ;(globalThis as unknown as Scope).app.send(`/choose ${choice}`, at)
    },
    [LATE, room] as const,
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

/** The server sends a join's log after the join, in a message of its own. */
const FIRST_TURN = /^\|turn\|1$/m

/** Each frame S got for the battle that is no join, against the battle as it stood at turn 1. */
function checkChat(frames: Frames): number {
  const bodies = frames.received
    .filter((frame) => frame.startsWith('>battle-'))
    .map((frame) => frame.slice(frame.indexOf('\n') + 1))
  let started: LiveBattle = NO_BATTLE
  for (const body of bodies) {
    started = receive(started, body)
    if (FIRST_TURN.test(started.log)) break
  }
  expect(started.log).toMatch(FIRST_TURN)
  const chatted = bodies
    .filter((body) => !messageOf(body).joins)
    .filter((body) => messageOf(body).chat.length > 0)
  for (const body of chatted) {
    for (const line of messageOf(body).chat.slice(1)) {
      expect(receive(started, line.text).log, line.text).toBe(started.log)
    }
  }
  return chatted.length
}

const hostOf = (line: string): string =>
  /^live-guard: refused (.+?)(?::\d+| \(lookup\))$/.exec(line)?.[1] ?? line

test('plays a practice battle to its end through the add-on', async ({ browser }) => {
  test.setTimeout(420_000)
  const tabs = await openTabs(browser, script, [PAGE, STAND_IN], { sockets: [SOCKET] })
  const frames: Frames = { sent: [], received: [] }
  const found = await findBattle(tabs, frames)
  const run: Run = { ...found, p: await joinBattle(tabs) }
  const presses = await test.step('plays a practice battle to its end', () =>
    playToEnd(run, seededRandom(11)))
  await expect(run.p.locator('#sentence')).toHaveText(ENDED)
  await test.step('sends each choice as one /choose and nothing else', () => {
    checkFrames(run)
  })
  const chatFrames = await test.step('puts no battle line after a chat line in one message', () =>
    checkChat(frames))
  expect(chatFrames, 'frames with chat').toBeGreaterThanOrEqual(2)
  await test.step('deletes the battle at the end', async () => {
    const left = () => Object.values(RELAY_KEYS).filter((key) => tabs.store.has(key))
    await expect.poll(left).toEqual([])
  })
  await test.step('connects to nothing off the machine', () => {
    const hosts = live.showdown.refused().map(hostOf)
    expect(hosts.filter((host) => !REFUSED_HOSTS.has(host))).toEqual([])
    expect(tabs.aborted).toEqual([])
    expect(tabs.errors).toEqual([])
  })
  const turns = Math.max(
    ...frames.received.flatMap((f) =>
      [...f.matchAll(/^\|turn\|(\d+)$/gm)].map((m) => Number(m[1])),
    ),
  )
  const refused = live.showdown.refused().map(hostOf)
  const { challengedAt = NaN, initAt = NaN } = frames
  const toInit = ((initAt - challengedAt) / 1000).toFixed(1)
  process.stdout.write(
    `live-practice: ${PRACTICE_FORMAT}, ${toInit} s from the challenge to |init|, ${String(turns)} turns, ${String(presses)} presses, ${String(chatFrames)} frames with chat; refused ${JSON.stringify(refused)}\n`,
  )
  await tabs.context.close()
})
