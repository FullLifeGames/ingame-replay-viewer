// What the specs of live play on the Gen 5 page share (#178, #230): the dev server, the add-on, a
// battle in @pkmn/sim, the Showdown tab with the old client that takes its messages, and the page
// that joins it.
import { expect, type Page } from '@playwright/test'
import { PRNG } from '@pkmn/sim'
import type { ViteDevServer } from 'vite'

import { startGen5Server } from '../scripts/gen5-serve.ts'
import { addonHeader, bundleAddon } from '../scripts/live-addon.ts'
import {
  LIVE_TEAMS,
  type LiveGame,
  playRound,
  startedBattle,
} from '../src/gen5/backend/live-testing.ts'
import { inRoom, ROOM } from '../src/web/addon/testing.ts'
import { CLIENT_OBJECT, startTabServers, type Tabs } from './live-tabs.ts'

export const GEN5 = 'http://127.0.0.1:5183'
/** The tabs' guard lets the dev server's own socket through, whatever its token, and no other. */
export const VITE_SOCKET = 'ws://127.0.0.1:5183/'
/** The join head a Showdown tab gets before the battle's log (R56). */
const HEAD = '|init|battle\n|title|p1 vs. p2\n'

/** What the tabs' windows offer to `page.evaluate`; the e2e compiles without the DOM types. */
type StandInScope = { standIn: { own: unknown } } & Record<
  string,
  { receive(text: string): void } | undefined
>

export interface LiveStack {
  servers: Awaited<ReturnType<typeof startTabServers>>
  gen5: ViteDevServer
  /** The add-on as the script manager's stand-in runs it. */
  script: string
}

export async function startLiveStack(): Promise<LiveStack> {
  const servers = await startTabServers()
  const gen5 = await startGen5Server()
  const { code } = await bundleAddon()
  const header = addonHeader({
    pageOrigin: GEN5,
    practiceOrigin: servers.showdown,
    showdown: true,
    builtAt: Date.now(),
  })
  return { servers, gen5, script: header + code }
}

export async function closeLiveStack({ gen5, servers }: LiveStack): Promise<void> {
  await gen5.close()
  await servers.close()
}

/** The first player's messages through `turn`, as a Showdown tab that joined at the start. */
export function battleTo(turn: number): { game: LiveGame; messages: string[] } {
  const { game } = startedBattle(LIVE_TEAMS)
  const prng = new PRNG('5,6,7,8')
  while (!game.live.p1.log.includes(`|turn|${String(turn)}\n`)) playRound(game, prng)
  const [first = '', ...rest] = game.messages.p1
  return { game, messages: [`${HEAD}${first}`, ...rest] }
}

/** What a Showdown tab that joins now gets: the whole log in one message, then the request. */
export function joinedNow(game: LiveGame): string[] {
  const all = game.messages.p1
  const log = all.filter((text) => !text.startsWith('|request|')).join('\n')
  const request = all.findLast((text) => text.startsWith('|request|')) ?? ''
  return [`${HEAD}${log}`, request]
}

/** What a Showdown tab that joins now gets where `who` of the player's fainted and may have been out
 * in the disguise of another, so the log leaves open who came in first (#260). */
export function disguisedNow(game: LiveGame, who: string): string[] {
  const [log = '', open = ''] = joinedNow(game)
  const [, , json = '{}'] = /^(\|request\|)(.*)$/.exec(open) ?? []
  const request = JSON.parse(json) as { side: { pokemon: Record<string, unknown>[] } }
  const found = request.side.pokemon.find(({ details }) => String(details).startsWith(who))
  if (found === undefined) throw new Error(`the player has no ${who}`)
  Object.assign(found, { condition: '0 fnt', baseAbility: 'illusion', ability: 'illusion' })
  return [log, `|request|${JSON.stringify(request)}`]
}

/** What a Showdown tab gets of a battle of Gen 4, which Black 2 does not play. */
export const otherGen = (): string[] =>
  battleTo(1).messages.map((text) => text.replace('|gen|5', '|gen|4'))

/** The Showdown tab with the old client, once the add-on has hooked it. */
export async function showdownTab(tabs: Tabs, { servers }: LiveStack): Promise<Page> {
  const tab = await tabs.open(`${servers.showdown}/${ROOM}?client=old`)
  await hooked(tab)
  return tab
}

export const hooked = (tab: Page) =>
  tab.waitForFunction((name) => {
    const scope = globalThis as unknown as StandInScope
    return scope[name] !== undefined && scope[name].receive !== scope.standIn.own
  }, CLIENT_OBJECT.old)

export async function receive(tab: Page, texts: readonly string[]): Promise<void> {
  await tab.evaluate(
    ([name, all]) => {
      for (const text of all) (globalThis as unknown as StandInScope)[name]?.receive(text)
    },
    [CLIENT_OBJECT.old, texts.map((text) => inRoom(text))] as const,
  )
}

/** The Gen 5 page in live play, once it has loaded the build files and found the add-on. */
export async function gen5Tab(tabs: Tabs): Promise<Page> {
  const tab = await tabs.open(`${GEN5}/?live=1`)
  await expect(tab.locator('#join')).toBeEnabled({ timeout: 60_000 })
  return tab
}
