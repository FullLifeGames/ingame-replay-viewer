// The Showdown tab of the practice run (#178): our stand-in for Showdown's client, played as a
// player plays Showdown. It picks a sample team, finds a battle and picks the lead at Team Preview,
// with no reload (ADR 0011); later it reloads at a menu, closes, ends with no warning as Android
// may, opens the battle's address again, and answers a request itself. It is the Showdown tab's
// driver for `--client stand-in` (gen5-live-practice-driver.ts); the real client reuses its close and
// its crash.
// scripts/gen5-live-practice.ts drives it.
import { join } from 'node:path'

import type { Page } from '@playwright/test'

import type { Tabs } from '../e2e/live-tabs.ts'
import type { ShowdownTab } from './gen5-live-practice-driver.ts'

/** The stand-in keeps the player's name in the tab's session; the browser hands it back to a tab
 * it opens again. */
const NAME_KEY = 'practice-name'
const JOINED = 'You are in your battle'
/** The page's width on a phone, for the frames of its team pick and lead. */
const PHONE = { width: 390, height: 844 }

/** What the stand-in's window offers to `evaluate`; the scripts compile without the DOM types. */
interface StandInScope {
  app: { send(text: string, room: string): void }
  sessionStorage: { getItem(key: string): string | null; setItem(key: string, v: string): void }
}

/** A frame of the tab at a phone's width, then back to the size it had. */
async function phoneShot(tab: Page, frames: string, name: string): Promise<void> {
  const size = tab.viewportSize()
  await tab.setViewportSize(PHONE)
  await tab.screenshot({ path: join(frames, `${name}-390.png`), fullPage: true })
  if (size !== null) await tab.setViewportSize(size)
}

/** Waits until the tab is in its battle again. */
const joined = (tab: Page) =>
  tab.locator('#status').filter({ hasText: JOINED }).waitFor({ timeout: 90_000 })

/** The sample team at place `at` of the stand-in's list, Find a battle and the lead at place
 * `lead` of the team at Team Preview; gives the tab and its battle's room once the tab is in its battle. */
async function findBattle(
  tabs: Tabs,
  standIn: string,
  { frames, at, lead }: { frames: string; at: number; lead: number | null },
): Promise<{ s: Page; room: string }> {
  const s = await tabs.open(`${standIn}/`)
  const status = s.locator('#status')
  await status.filter({ hasText: 'You play as' }).waitFor({ timeout: 60_000 })
  await s.locator('#team').selectOption(String(at))
  await phoneShot(s, frames, 'standin-team')
  await s.locator('#find').click()
  await s.waitForURL(/\/battle-/, { timeout: 90_000 })
  // A format without Team Preview asks for no lead.
  if (lead !== null) {
    await status.filter({ hasText: 'Pick your lead.' }).waitFor({ timeout: 60_000 })
    await phoneShot(s, frames, 'standin-lead')
    await s.locator('#leads button').nth(lead).click()
  }
  await joined(s)
  await phoneShot(s, frames, 'standin-joined')
  return { s, room: new URL(s.url()).pathname.slice(1) }
}

/** Reloads the tab, as the player may at any time; resolves once it is in its battle again. */
async function reloadTab(tabs: Tabs, s: Page): Promise<void> {
  await tabs.reload(s)
  await joined(s)
}

/** The player's name the tab keeps. */
const nameOf = (s: Page): Promise<string> =>
  s.evaluate(
    (key) => (globalThis as unknown as StandInScope).sessionStorage.getItem(key) ?? '',
    NAME_KEY,
  )

/** Closes the tab as a player does: the page gets its `pagehide`. */
export async function closeTab(s: Page): Promise<void> {
  await s.close({ runBeforeUnload: true })
}

/** How long the crash and the close of a crashed tab may take: the command that crashes the
 * renderer never answers. */
const CRASH_MS = 30_000

/** Ends the tab with no warning, as Android may end a tab in the background: its renderer
 * crashes, so the page gets no `pagehide`, and then the tab goes. True once the tab crashed. */
export async function crashTab(s: Page): Promise<boolean> {
  const crashed = s.waitForEvent('crash', { timeout: CRASH_MS }).then(
    () => true,
    () => false,
  )
  const session = await s.context().newCDPSession(s)
  void session.send('Page.crash').catch(() => undefined)
  const done = await crashed
  const late = new Promise((resolve) => setTimeout(resolve, CRASH_MS))
  await Promise.race([s.close().catch(() => undefined), late])
  return done
}

/** Opens the battle's address in a new tab, which the browser gives the player's name back, as
 * it does for a tab it opens again; resolves once the tab is in its battle. */
async function reopenTab(tabs: Tabs, standIn: string, room: string, name: string) {
  const s = await tabs.open(`${standIn}/${room}`, (tab) => {
    void tab.addInitScript(
      ([key, value]) => {
        ;(globalThis as unknown as StandInScope).sessionStorage.setItem(key, value)
      },
      [NAME_KEY, name] as const,
    )
  })
  await joined(s)
  return s
}

/** The tab's own client sends `choice` for the open request, as the player may in that tab. */
async function ownChoice(s: Page, room: string, choice: string): Promise<void> {
  await s.evaluate(
    ([text, at]) => {
      ;(globalThis as unknown as StandInScope).app.send(`/choose ${text}`, at)
    },
    [choice, room] as const,
  )
}

/** A frame of the tab at the size it has. */
export async function tabShot(s: Page, frames: string, name: string): Promise<void> {
  await s.screenshot({ path: join(frames, `${name}.png`) })
}

/** The stand-in at `origin` as the Showdown tab's driver, taking the team at place `at` and
 * leading with its member at place `lead`. */
export const standInTab = (origin: string, at = 0, lead: number | null = 0): ShowdownTab => ({
  kind: 'stand-in',
  findBattle: (tabs, frames) => findBattle(tabs, origin, { frames, at, lead }),
  reload: reloadTab,
  close: closeTab,
  crash: crashTab,
  reopen: (tabs, room, name) => reopenTab(tabs, origin, room, name),
  ownChoice,
  name: nameOf,
  frame: tabShot,
})
