// The browser's part of the run through the add-on (scripts/live-emerald-practice.ts, #194): the two
// tabs with the add-on as the page server writes it, every request and page error of both, the
// battle from the dump's pick to the last picture, what Showdown got against what the page handed
// out (e2e/live-send-counter.ts), and the verdict on it.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Browser, BrowserContext, Page } from '@playwright/test'
import { runnerImport } from 'vite'

import { look } from '../e2e/live-emerald-keys.ts'
import { chooses, countSends } from '../e2e/live-send-counter.ts'
import { openTabs, type Tabs } from '../e2e/live-tabs.ts'
import { DUMP } from '../e2e/wasm-hook.ts'
import { ADDON_SCRIPT, PRACTICE_FOE } from '../src/web/practice/live-names.ts'
import { clientFlow, PLAYER_NAME } from './gen5-live-practice-client.ts'
import {
  type BattleFound,
  showdownSetup,
  type ShowdownTab,
  showdownTab,
} from './gen5-live-practice-driver.ts'
import { linkLine } from './gen5-live-practice-steps.ts'
import { pause } from './gen5-live-waits.ts'
import { tabShot } from './gen5-live-practice-tabs.ts'
import { log } from './gen5-page.ts'
import { isLocalRequest, RequestLog } from './gen5-requests.ts'
import { EMERALD_PREFIX } from './live-emerald-files.ts'
import {
  type DoubleRun,
  nextMenu,
  playMenu,
  type RunCtx,
  shotOnce,
} from './live-emerald-practice-menus.ts'
import { runFormat, type RunOptions } from './live-emerald-practice-options.ts'
import type * as Picks from './live-emerald-practice-picks.ts'
import { playDoubleMenu } from './live-emerald-practice-rounds.ts'
import {
  gimmickFaults,
  pickFaults,
  runFaults,
  sceneLines,
  strayRequests,
  winnerFaults,
} from './live-emerald-practice-verdict.ts'
import { EmeraldWatch } from './live-emerald-practice-watch.ts'
import { refusedHost } from './live-refused.ts'
import type { Live } from './live-serve.ts'
import { watchPageErrors } from './live-silent-sounds.ts'
import { TurnTimes } from './live-turn-times.ts'

const VIEWPORT = { width: 1280, height: 1000 }
const BUILD_MS = 120_000
/** How long the page's result line and the emptied store may take after the game's END. */
const END_MS = 30_000

export interface Run extends RunOptions {
  readonly live: Live
  /** The page server's origin. */
  readonly origin: string
  readonly deadline: number
  readonly picks: typeof Picks
}

/** The picks load through Vite's module runner: src/live/ imports without extensions. */
export async function loadPicks(): Promise<typeof Picks> {
  const path = join(import.meta.dirname, 'live-emerald-practice-picks.ts')
  const runner = { configFile: false, logLevel: 'silent' } as const
  return (await runnerImport<typeof Picks>(path, runner)).module
}

/** Everything the tabs asked for, and what went wrong in them. */
interface Traffic {
  readonly seen: string[]
  readonly pageErrors: string[]
  /** The Emerald page's own requests. */
  readonly requests: RequestLog
}

/** Lists every request, socket and page error of the context's tabs. */
function watchContext(context: BrowserContext, origin: string, client: string): Traffic {
  const traffic: Traffic = { seen: [], pageErrors: [], requests: new RequestLog(true, origin) }
  context.on('request', (request) => traffic.seen.push(request.url()))
  watchPageErrors(
    context,
    (url) => url.startsWith(`${client}/`),
    (message) => traffic.pageErrors.push(message),
  )
  context.on('page', (tab) => {
    tab.on('websocket', (socket) => traffic.seen.push(socket.url()))
    tab.on('crash', () => traffic.pageErrors.push('a tab crashed'))
  })
  return traffic
}

/** Holds each request of the Emerald page to its own origin, GET and no body: the dump stays. */
function watchEmerald(tab: Page, origin: string, requests: RequestLog): void {
  tab.on('request', (request) => {
    const url = request.url()
    const body = request.postDataBuffer()
    log(`the Emerald page: ${request.method()} ${url}`)
    requests.seen({ method: request.method(), url, bodyBytes: body?.length })
    if (!isLocalRequest(url, origin)) requests.refuse(url, 'off the page’s origin')
  })
  tab.on('websocket', (socket) => {
    requests.socket(socket.url())
  })
  tab.on('console', (message) => {
    if (message.type() === 'error') log(`the Emerald page: console error ${message.text()}`)
  })
}

/** The add-on as the page server writes it for this address; its header must name both tabs. */
async function servedAddon(origin: string, client: string): Promise<string> {
  const answer = await fetch(`${origin}/live/${ADDON_SCRIPT}`)
  const script = await answer.text()
  for (const match of [`${origin}/live/*`, `${client}/*`]) {
    if (!answer.ok || !script.split('\n').some((line) => line.endsWith(` ${match}`)))
      throw new Error(`the served add-on does not run on ${match}`)
  }
  return script
}

/** Picks the dump and joins: the game starts once the battle's first part is there. */
export async function joinPage(p: Page): Promise<void> {
  await p.locator('#join:not([disabled])').waitFor({ timeout: BUILD_MS })
  // The bytes under a name of ours: the dump's own name reaches neither the page nor a log.
  const buffer = readFileSync(DUMP)
  await p.locator('#dump').setInputFiles({ name: 'dump.gba', mimeType: '', buffer })
  await p
    .locator('#status')
    .filter({ hasText: /^Waiting for your battle|^Your dump is US Emerald/ })
    .waitFor({ timeout: BUILD_MS })
  await p.locator('#join').click()
  log(`joined; the page says "${(await p.locator('#status').textContent()) ?? ''}"`)
}

/** Plays every menu; false when the limit of turns ended the run before the battle's end. */
async function play(ctx: RunCtx, turns: number | undefined): Promise<boolean> {
  for (let menu = await nextMenu(ctx); menu !== 'ended'; menu = await nextMenu(ctx)) {
    if (ctx.double === undefined) await playMenu(ctx, menu)
    else await playDoubleMenu(ctx, ctx.double, menu)
    if (turns !== undefined && ctx.turn > turns) return false
  }
  return true
}

interface Ending {
  readonly run: Run
  readonly ctx: RunCtx
  readonly s: Page
  readonly room: string
}

/** The winner in its three places, and the add-on's store, once the game played its END. */
async function endFaults({ run, ctx, s, room }: Ending): Promise<string[]> {
  const until = Date.now() + END_MS
  let line = await linkLine(ctx.p)
  while (line === '' && Date.now() < until) {
    await pause(250)
    line = await linkLine(ctx.p)
  }
  const { outcome, status } = await look(ctx.p)
  const lines = await clientFlow(run.client).log(s, room)
  const end = lines.filter((each) => ctx.picks.hasEnded(each))
  log(`END at frame ${String(status?.finishedAt)}, after ${String(status?.done)} instructions`)
  log(`the winner: Showdown's log ${end.join(' ')}; the page "${line}"; the module ${outcome}`)
  const faults = winnerFaults(
    { log: lines, line, outcome },
    { near: PLAYER_NAME, far: PRACTICE_FOE },
  )
  if (status?.finished !== true) faults.push('the page ended before the game’s END')
  while (ctx.picks.storedIn(ctx.tabs.store).keys.length > 0 && Date.now() < until) await pause(250)
  const left = ctx.picks.storedIn(ctx.tabs.store).keys
  if (left.length > 0) faults.push(`the add-on’s store still holds ${left.join(', ')}`)
  return faults
}

/** Each difference between what the Showdown tab sent and what the page handed out. The add-on
 * sends a pick after the page handed it out, so the last one gets its time. */
async function sentFaults({ ctx, s, room }: Ending): Promise<string[]> {
  const until = Date.now() + END_MS
  for (;;) {
    const handed = (await look(ctx.p)).choices.map(({ choice }) => choice)
    const sent = await chooses(s, room)
    const faults = pickFaults(sent, handed)
    if (faults.length === 0 || Date.now() > until) {
      log(
        `picks: the page handed out ${String(handed.length)}, the tab sent ${String(sent.length)}`,
      )
      return faults
    }
    await pause(250)
  }
}

/** The battle's faults, the one that ended it included. */
async function battleFaults(end: Ending): Promise<string[]> {
  const { run, ctx } = end
  try {
    await joinPage(ctx.p)
    await shotOnce(ctx, 'joined')
    if (await play(ctx, run.turns)) return await endFaults(end)
    log(`SHORT RUN: stopped after turn ${String(run.turns)} as asked; no winner was compared`)
    return []
  } catch (error) {
    log(`at the fault: ${JSON.stringify(await look(ctx.p).catch(String))}`)
    return [(error as Error).message.split('\n')[0] ?? '']
  }
}

/** The last picture of each tab; a tab that gives none is a line in the log. */
async function lastShots(ctx: RunCtx, s: Page): Promise<void> {
  const shots = [shotOnce(ctx, 'end-page'), tabShot(s, ctx.frames, 'end-showdown')]
  for (const result of await Promise.allSettled(shots)) {
    if (result.status === 'rejected') log(`no last picture: ${String(result.reason)}`)
  }
}

/** What the tabs and the server asked for, as faults; the log gets the counts either way. */
function trafficFaults(run: Run, tabs: Tabs, traffic: Traffic, origins: readonly string[]) {
  const { seen, pageErrors, requests } = traffic
  const refused = run.live.showdown.refused()
  const stray = strayRequests(seen, origins)
  log(`both tabs: ${String(seen.length)} requests and sockets, ${String(stray.length)} off ours`)
  log(`the tabs' guard ended ${JSON.stringify(tabs.aborted)}`)
  log(`the Showdown server's guard refused ${[...new Set(refused.map(refusedHost))].join(', ')}`)
  log(`the Emerald page: ${requests.summary()}`)
  log(`page errors: ${JSON.stringify([...pageErrors, ...tabs.errors])}`)
  return runFaults({
    aborted: tabs.aborted,
    stray,
    refused,
    pageErrors: [...pageErrors, ...tabs.errors],
    page: requests.failed ? [requests.summary()] : [],
  })
}

/** The Showdown tab in its battle, then the Emerald page beside it. */
async function openBoth(run: Run, tabs: Tabs, showdown: ShowdownTab, requests: RequestLog) {
  const found: BattleFound = await showdown.findBattle(tabs, run.frames)
  log(`the Showdown tab (${run.client}) is in ${found.room}`)
  const p = await tabs.open(`${run.origin}${EMERALD_PREFIX}`, (tab) => {
    watchEmerald(tab, run.origin, requests)
  })
  return { ...found, p }
}

/** The picks of a double's run; none in a single. */
function doubleRun({ format, seed, picks }: Run): DoubleRun | undefined {
  const { doubles, leads } = runFormat(format)
  if (!doubles) return undefined
  const act = picks.doubleActor(picks.speciesIn(format), seed)
  return { act, brought: leads.length > 2 ? leads.length : undefined }
}

/** Plays the run in `browser`; its faults by name, none when it passed. */
export async function inBrowser(browser: Browser, run: Run): Promise<string[]> {
  const setup = showdownSetup(run.client, run.origin)
  const script = await servedAddon(run.origin, setup.origin)
  const options = { sockets: setup.sockets, context: { viewport: VIEWPORT } }
  const tabs = await openTabs(browser, script, setup.origins, options)
  await countSends(tabs.context, run.client)
  const traffic = watchContext(tabs.context, run.origin, setup.origin)
  const team = run.picks.teamOf(run.format)
  const { leads } = runFormat(run.format)
  const showdown = showdownTab(run.client, setup.origin, team, { lead: leads })
  const { s, room, p } = await openBoth(run, tabs, showdown, traffic.requests)
  const ctx: RunCtx = {
    p,
    tabs,
    picks: run.picks,
    act: run.picks.practiceActor(run.seed, run.format),
    double: doubleRun(run),
    times: new TurnTimes(),
    frames: run.frames,
    deadline: run.deadline,
    watch: new EmeraldWatch(),
    seen: new Map(),
    shots: new Set(),
    menus: 0,
    turn: 0,
    refusals: 0,
  }
  const faults = await battleFaults({ run, ctx, s, room })
  faults.push(...(await sentFaults({ run, ctx, s, room })))
  const { gimmicks } = runFormat(run.format)
  faults.push(...gimmickFaults(gimmicks, ctx.seen, await clientFlow(run.client).log(s, room)))
  await lastShots(ctx, s)
  log(`${String(ctx.turn)} turns, ${String(ctx.menus)} menus`)
  log(ctx.times.line() ?? 'seconds a turn: no two turns in a row')
  for (const line of sceneLines(ctx.seen, ctx.double !== undefined, gimmicks)) log(line)
  return [...faults, ...trafficFaults(run, tabs, traffic, setup.origins)]
}
