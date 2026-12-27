// The run through the add-on (#194): a whole practice battle in Emerald, as a player plays it, in
// headless Chromium: Gen 9 OU, or with --format Gen 9 Doubles OU or VGC (#251), Champions VGC or
// National Dex, in whose formats the run picks a Mega Evolution or a Z-Move in the game (#252), or a
// Random Battle (#258), in Gen 8 with a Dynamax in the game (#259). Showdown's own
// client, served on the build machine, takes the first sample team of the format, challenges
// Practice Foe and picks the leads, or four of six with the first member left at home. The built
// Emerald page takes the dump and joins through the add-on as the page server writes it, and the
// near side's picks go in by the page's keys (live-emerald-practice-picks.ts). The local Showdown
// server, the client, the page and the foe all run on this machine on ports of their own
// (PRACTICE_PORTS), and the guard sits in this process.
// Exit 1, each fault by name, on a winner that Showdown's log, the page's line and the module's
// outcome do not agree on, on a pick the Showdown tab sent that the page did not hand out, or one it
// handed out that the tab did not send, on a request or a socket off the two pages' origins, a host
// the Showdown server asked for, a page error, a game that hangs or stops, and a choice other than
// the keys picked. A scene that did not come up is printed by name. `--turns` ends the run after
// that many turns, to try the setup. The pictures go to --frames, out of the tracked tree
// (ADR 0002).
// With --room the run plays in Showdown's battle room instead (live-emerald-room.ts, #248), and
// with --whole one battle there to its winner, both sides at random (#258): Gen 9 OU, Doubles OU,
// Random Battle or Random Doubles. With --reload <turn> it reloads the Showdown tab at that turn's
// menu, and Emerald catches up with the battle (#260).
// Usage: npm run live:emerald -- --frames <dir> [--format gen9ou|gen9doublesou|gen9vgc2025regi|
//        gen9championsvgc2026regmd|gen9nationaldex|gen9nationaldexdoubles]
//        [--client old|new] [--seed <n>] [--turns <n>] [--minutes 70]
//        [--room [--browser chromium|firefox] [--https] [--whole | --reload <turn>]], without VGC 2025 Reg I
import type { Server } from 'node:http'
import { mkdirSync } from 'node:fs'

import { chromium } from '@playwright/test'

import { missingForModule } from '../e2e/wasm-hook.ts'
import { startBuiltServer } from './gen5-built.ts'
import { portsFor, PRACTICE_PORTS } from './gen5-live-practice-driver.ts'
import { log } from './gen5-page.ts'
import { GEN5_PATHS } from './gen5-paths.ts'
import { prepareEmerald } from './live-emerald-build.ts'
import { emeraldFolders } from './live-emerald-files.ts'
import { type RunOptions, runOptions } from './live-emerald-practice-options.ts'
import { verdictLine } from './live-emerald-practice-verdict.ts'
import { inBrowser, loadPicks } from './live-emerald-practice-steps.ts'
import { runRoom } from './live-emerald-room.ts'
import { configHash, stopLive, watchdog } from './live-run-end.ts'
import { buildLivePages, type Live, LIVE_FOLDERS, startLive } from './live-serve.ts'

const NAME = 'live-emerald-practice'
const ORIGIN = `http://127.0.0.1:${String(PRACTICE_PORTS.page)}`

/** Live play with Emerald's built page, on the practice run's ports. */
async function startServers({ client, seed }: RunOptions): Promise<Live> {
  const folder = LIVE_FOLDERS.emeraldRun
  const emerald = emeraldFolders(folder)
  if (!(await prepareEmerald(emerald, log))) throw new Error('Emerald’s page is not served')
  await buildLivePages(folder)
  const live = await startLive({ host: false, ports: portsFor(client), seed, folder, emerald })
  if (live.client !== undefined) return live
  await stopLive(live)
  throw new Error('Showdown’s client did not start; see the line above')
}

const closed = (server: Server) =>
  new Promise<void>((resolve) => {
    server.close(() => {
      resolve()
    })
    server.closeAllConnections()
  })

/** Plays the battle beside the servers; its faults by name. */
async function played(options: RunOptions, live: Live, deadline: number): Promise<string[]> {
  const picks = await loadPicks()
  const page = { host: false, port: PRACTICE_PORTS.page }
  const server = await startBuiltServer(page, GEN5_PATHS, live.routes)
  const browser = await chromium.launch()
  try {
    return await inBrowser(browser, { ...options, live, origin: ORIGIN, deadline, picks })
  } finally {
    await browser.close()
    await closed(server)
  }
}

async function main(): Promise<void> {
  const options = runOptions(process.argv.slice(2))
  const missing = missingForModule().length
  if (missing > 0)
    throw new Error(`${String(missing)} of the dump and Emerald's outputs are missing`)
  mkdirSync(options.frames, { recursive: true })
  if (options.room !== undefined) process.exit(await runRoom(options, options.room))
  const { client, seed, minutes } = options
  log(
    `${NAME}: ${options.format}, client ${client}, seed ${String(seed)}, ${String(minutes)} minutes`,
  )
  const before = configHash()
  const begin = Date.now()
  const deadline = begin + minutes * 60_000
  const live = await startServers(options)
  watchdog(NAME, live, deadline)
  let faults: string[]
  try {
    faults = await played(options, live, deadline)
  } catch (error) {
    faults = [(error as Error).message]
  } finally {
    await stopLive(live)
  }
  if (configHash() !== before) faults.push('the fetched checkout’s config changed')
  for (const fault of faults) log(`FAULT ${fault}`)
  const took = ((Date.now() - begin) / 60_000).toFixed(1)
  log(`${NAME}: ${verdictLine(faults, options.turns, took)}`)
  process.exit(faults.length === 0 ? 0 : 1)
}

if (import.meta.main) await main()
