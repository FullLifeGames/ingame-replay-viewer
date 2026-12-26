// The two tabs of the Emerald live page's browser tests (#193, #194): the page with the add-on and
// the Showdown stand-in tab, and the servers behind them. `emeraldTabs` registers the hooks of the
// test file that calls it and returns the call that opens a battle.
import { expect, test } from '@playwright/test'

import { addonHeader, bundleAddon } from '../scripts/live-addon.ts'
import type { Gen9Game } from '../src/gen3/live-sim-testing.ts'
import { EmeraldBattle, feed, showdownTab, watchStart } from './live-emerald-battle.ts'
import { openTabs, startTabServers, type Tabs } from './live-tabs.ts'

export const PAGE = '/live/emerald/'
const ORIGIN = 'http://localhost:5178'

interface AddonScope {
  irvAddon?: unknown
}

export function emeraldTabs() {
  let servers: Awaited<ReturnType<typeof startTabServers>>
  let script = ''
  let tabs: Tabs | undefined

  test.beforeAll(async () => {
    servers = await startTabServers()
    const { code } = await bundleAddon()
    script =
      addonHeader({
        pageOrigin: servers.page,
        practiceOrigin: servers.showdown,
        viewerOrigin: ORIGIN,
        showdown: false,
        builtAt: Date.now(),
      }) + code
  })

  test.afterAll(async () => {
    await servers.close()
  })

  test.afterEach(async () => {
    if (tabs === undefined) return
    expect(tabs.aborted).toEqual([])
    expect(tabs.errors).toEqual([])
    await tabs.context.close()
    tabs = undefined
  })

  /** Alice's battle in two tabs: the Emerald page with the add-on, which joined it, and the
   * Showdown tab that holds it. A `room` of its own, which names the battle's format, is for a
   * test that goes no further than the join. */
  return async function opened(
    browser: Parameters<typeof openTabs>[0],
    game: Gen9Game,
    press: 'click' | 'enter' | 'none' = 'click',
    room?: string,
  ) {
    tabs = await openTabs(browser, script, [servers.showdown, ORIGIN], {
      // The dev server's hot reload socket.
      sockets: [`ws://localhost:5178/`],
    })
    await watchStart(tabs)
    const showdown = await showdownTab(tabs, servers.showdown, room)
    const more = await feed(showdown, game, room)
    const page = await tabs.open(`${ORIGIN}${PAGE}`)
    await page.waitForFunction(() => (globalThis as unknown as AddonScope).irvAddon !== undefined)
    await expect(page.locator('#join')).toBeEnabled()
    if (press === 'click') await page.locator('#join').click()
    else if (press === 'enter') {
      await page.locator('#join').focus()
      await page.keyboard.press('Enter')
    }
    return { page, battle: new EmeraldBattle(showdown, page, game, more) }
  }
}
