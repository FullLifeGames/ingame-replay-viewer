// A battle on the Emerald live page by keys (#193): the Showdown stand-in's tab fed from a battle of
// @pkmn/sim, the choices that tab sends, the page's keyboard at the game's pace (the key scripts of
// the module run, scripts/wasm-run-choose-keys.ts) and the instructions the page gave the game. With
// LIVE_EMERALD_FRAMES set to a folder, `shot` writes the page there; the folder stays out of the
// tracked tree, since the page shows frames of the game (ADR 0002).
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page } from '@playwright/test'
import { runnerImport } from 'vite'

import { KEY_TIMING, type MenuKeys } from '../scripts/wasm-run-choose-keys.ts'
import { REPO_DIR } from '../scripts/rom-paths.ts'
import type { Gen9Game } from '../src/gen3/live-sim-testing.ts'
import type * as Decode from '../src/gen3/stream/decode.ts'
import { STREAM_OFFSET } from '../src/gen3/stream/format.ts'
import type { Instruction } from '../src/gen3/stream/instructions.ts'
import type { Player } from '../src/script/types.ts'
import { inRoom } from '../src/web/addon/testing.ts'
import type * as Words from '../src/web/live/emerald-words.ts'
import { KEY_TABLE } from '../src/web/live/keys.ts'
import { partsWritten } from '../src/web/wasm/live-channel.ts'
import { CLIENT_OBJECT, type Tabs } from './live-tabs.ts'

const ROOM = 'battle-gen9ou-1'
const FRAMES = process.env.LIVE_EMERALD_FRAMES

interface Client {
  receive(text: string): void
  send(text: string, room: string): void
}
type StandInScope = Record<string, Client | undefined> & {
  standIn: { own: unknown; sent: [string, string][] }
}

interface LiveHook {
  progress(): { phase: string; menu?: number; rqid?: number; stopped?: string }
  choices(): { press: number; choice: string }[]
  status(): { frame: number; finished: boolean; paused: boolean; failure?: string } | undefined
}
interface PageScope {
  irvEmeraldLive: LiveHook
  /** The stream and the live channel of the last start message (`watchStart`). */
  irvStart?: { stream: Uint8Array; live: SharedArrayBuffer }
}

/** The Showdown stand-in tab with the old client, once the add-on has hooked it. */
export async function showdownTab(tabs: Tabs, origin: string): Promise<Page> {
  const tab = await tabs.open(`${origin}/${ROOM}?client=old`)
  await tab.waitForFunction((name) => {
    const scope = globalThis as unknown as StandInScope
    return scope[name] !== undefined && scope[name].receive !== scope.standIn.own
  }, CLIENT_OBJECT.old)
  return tab
}

/** Hands `texts` to the stand-in's client, as the server sends them. */
async function receive(tab: Page, texts: readonly string[]): Promise<void> {
  await tab.evaluate(
    ([name, each]) => {
      for (const text of each) (globalThis as unknown as StandInScope)[name]?.receive(text)
    },
    [CLIENT_OBJECT.old, texts.map((text) => inRoom(text, ROOM))] as const,
  )
}

/** Hands Alice's messages of `game` to the stand-in's client and returns the call that hands on the
 * ones that came since. The client joins the room first, as the server's join message lets it. */
export async function feed(tab: Page, game: Gen9Game): Promise<() => Promise<void>> {
  let fed = 0
  const more = async () => {
    const texts = game.messages.p1.slice(fed)
    fed = game.messages.p1.length
    await receive(tab, texts)
  }
  await receive(tab, ['|init|battle'])
  await more()
  return more
}

/** Keeps the page's start message to its worker, whose buffers the worker shares. */
export async function watchStart(tabs: Tabs): Promise<void> {
  await tabs.context.addInitScript(`{
    const post = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (message, ...rest) {
      if (message?.buffers?.live !== undefined) {
        globalThis.irvStart = { stream: message.stream.slice(), live: message.buffers.live }
      }
      return post.call(this, message, ...rest)
    }
  }`)
}

// These modules reach JSON tables by bare imports, which vite reads and the test process does not.
const load = async <T>(path: string): Promise<T> =>
  (await runnerImport<T>(join(REPO_DIR, path), { configFile: false, logLevel: 'silent' })).module

/** The page's own sentences. */
export const emeraldWords = () => load<typeof Words>('src/web/live/emerald-words.ts')

const codeOf = (key: string): string => {
  const row = KEY_TABLE.find((each) => each.key === key)
  if (row === undefined) throw new Error(`the page has no key for ${key}`)
  return row.code
}

/** The page's live play as its test hook shows it. */
const look = (page: Page) =>
  page.evaluate(() => {
    const { irvEmeraldLive: live } = globalThis as unknown as PageScope
    return { progress: live.progress(), choices: live.choices(), status: live.status() }
  })

/** Alice's side of a battle in two tabs: her keys on the Emerald page, and the Showdown stand-in's
 * tab that feeds the page and sends its choices. */
export class EmeraldBattle {
  private heard = 0
  private readonly showdown: Page
  private readonly page: Page
  readonly game: Gen9Game
  private readonly more: () => Promise<void>

  constructor(showdown: Page, page: Page, game: Gen9Game, more: () => Promise<void>) {
    this.showdown = showdown
    this.page = page
    this.game = game
    this.more = more
  }

  look() {
    return look(this.page)
  }

  /** The next battle of the same two tabs: the Showdown tab holds `game` in the room once more. */
  async next(game: Gen9Game): Promise<EmeraldBattle> {
    const more = await feed(this.showdown, game)
    const next = new EmeraldBattle(this.showdown, this.page, game, more)
    // The stand-in holds the choices of both battles.
    next.heard = this.heard
    return next
  }

  async frame(): Promise<number> {
    const { status } = await this.look()
    expect(status?.failure).toBeUndefined()
    return status?.frame ?? 0
  }

  /** Waits until the game has played `frames` more frames, or failed. */
  async play(frames: number): Promise<void> {
    const until = (await this.frame()) + frames
    await this.page.waitForFunction(
      (end) => {
        const status = (globalThis as unknown as PageScope).irvEmeraldLive.status()
        return status !== undefined && (status.failure !== undefined || status.frame >= end)
      },
      until,
      { polling: 'raf', timeout: 60_000 },
    )
    await this.frame()
  }

  /** Waits until the game stands at menu `menu` with the player's pick open; its request's ID. */
  async menu(menu: number): Promise<string> {
    const rqid = this.game.live.p1.request?.rqid
    await expect
      .poll(async () => (await this.look()).progress, { timeout: 180_000, intervals: [250] })
      .toEqual({ phase: 'menu', menu, rqid })
    // The module run's own wait before a menu's first key.
    await this.play(KEY_TIMING.screen)
    return String(rqid)
  }

  /** Presses a menu's keys on the page, at the pace of the module run. */
  async press({ keys }: MenuKeys, name?: string): Promise<void> {
    for (const entry of keys) {
      if (!('key' in entry)) throw new Error('the page closes a menu by itself')
      if (entry.shot !== undefined && name !== undefined) await this.shot(`${name}-${entry.shot}`)
      // A tap: the page holds its bit for the frames the game needs. A key held from here would last
      // as long as the test's own calls, and the game repeats a direction held for 40 frames.
      await this.page.keyboard.press(codeOf(entry.key))
      await this.play(entry.gap)
    }
  }

  /** The next choice the Showdown tab sends, as `move 1|3`. */
  async sent(): Promise<string> {
    const read = () =>
      this.showdown.evaluate(() =>
        (globalThis as unknown as StandInScope).standIn.sent
          .map(([text]) => text)
          .filter((text) => text.startsWith('/choose ')),
      )
    await expect.poll(read, { timeout: 20_000 }).toHaveLength(this.heard + 1)
    this.heard += 1
    return ((await read()).at(-1) ?? '').slice('/choose '.length)
  }

  /** Alice's own choice in her Showdown tab, by its client. */
  async chooseThere(choice: string): Promise<string> {
    const rqid = String(this.game.live.p1.request?.rqid)
    await this.showdown.evaluate(
      ([name, text, room]) => {
        ;(globalThis as unknown as StandInScope)[name]?.send(text, room)
      },
      [CLIENT_OBJECT.old, `/choose ${choice}|${rqid}`, ROOM] as const,
    )
    return this.sent()
  }

  /** The server: gives the simulator `choice` without its request's ID, and sends what follows. */
  async serve(player: Player, choice: string): Promise<boolean> {
    const taken = this.game.offer(player, choice.replace(/\|.*$/, ''))
    await this.more()
    return taken
  }

  /** Every instruction the page gave the game: the stream it started with and the parts since. */
  async given(): Promise<readonly Instruction[]> {
    const [stream, live] = await this.page.evaluate(() => {
      const { irvStart } = globalThis as unknown as PageScope
      if (irvStart === undefined) throw new Error('no game started')
      return [[...irvStart.stream], [...new Uint8Array(irvStart.live)]] as const
    })
    const shared = new SharedArrayBuffer(live.length)
    new Uint8Array(shared).set(live)
    const bytes = Uint8Array.from([...stream, ...partsWritten(shared)])
    const header = new DataView(bytes.buffer)
    const offset = header.getUint32(STREAM_OFFSET.instructionsOffset, true)
    header.setUint32(STREAM_OFFSET.instructionsLength, bytes.length - offset, true)
    const { decodeStream } = await load<typeof Decode>('src/gen3/stream/decode.ts')
    return decodeStream(bytes).instructions
  }

  /** The page as it stands, without the dump's file name, when LIVE_EMERALD_FRAMES names a folder. */
  async shot(name: string): Promise<void> {
    if (FRAMES === undefined) return
    mkdirSync(FRAMES, { recursive: true })
    const path = join(FRAMES, `${name}.png`)
    await this.page.screenshot({ path, fullPage: true, mask: [this.page.locator('#dump')] })
  }
}
