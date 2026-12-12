// The Emerald live page at /live/emerald/ in Chromium (#193). These tests need no dump: the page
// before a battle, the add-on's refusals at turn 1 by name, a file that is no Emerald, and the key
// table. The add-on runs in a Showdown stand-in tab and on the page, through the script manager's
// stand-in (live-tabs.ts), and the Showdown messages come from @pkmn/sim. The page's own server is
// the dev server on the lane's e2e port; no request leaves the two origins.
import { expect, type Page, test } from '@playwright/test'

import { addonHeader, bundleAddon } from '../scripts/live-addon.ts'
import { Gen9Game, setOf } from '../src/gen3/live-sim-testing.ts'
import { inRoom } from '../src/web/addon/testing.ts'
import { SAID } from '../src/web/practice/live-said.ts'
import { DUMP, missingForModule } from './wasm-hook.ts'
import { CLIENT_OBJECT, openTabs, startTabServers, type Tabs } from './live-tabs.ts'

const PAGE = '/live/emerald/'
const ORIGIN = 'http://localhost:5178'
const ROOM = 'battle-gen9ou-1'
const REFUSAL_PLAY_THERE = 'Play it in your Showdown tab.'

interface StandIn {
  receive(text: string): void
}
type Scope = Record<string, StandIn | undefined> & { standIn: { own: unknown } }
interface AddonScope {
  irvAddon?: unknown
}

let servers: Awaited<ReturnType<typeof startTabServers>>
let script = ''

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

let tabs: Tabs | undefined

test.afterEach(async () => {
  if (tabs === undefined) return
  expect(tabs.aborted).toEqual([])
  expect(tabs.errors).toEqual([])
  await tabs.context.close()
  tabs = undefined
})

/** The Showdown stand-in tab with the old client, once the add-on has hooked it. */
async function showdownTab(opened: Tabs): Promise<Page> {
  const tab = await opened.open(`${servers.showdown}/${ROOM}?client=old`)
  await tab.waitForFunction((name) => {
    const scope = globalThis as unknown as Scope
    return scope[name] !== undefined && scope[name].receive !== scope.standIn.own
  }, CLIENT_OBJECT.old)
  return tab
}

/** Hands Alice's messages of `game` to the stand-in's client, as the server does. */
async function feed(tab: Page, game: Gen9Game): Promise<void> {
  await tab.evaluate(
    ([name, texts]) => {
      for (const text of texts) (globalThis as unknown as Scope)[name]?.receive(text)
    },
    // The client joins the room first, as the server's join message lets it.
    [
      CLIENT_OBJECT.old,
      ['|init|battle', ...game.messages.p1].map((text) => inRoom(text, ROOM)),
    ] as const,
  )
}

/** The Emerald page in a tab with the add-on, and the Showdown tab that holds `game`'s battle. */
async function joined(
  browser: Parameters<typeof openTabs>[0],
  game: Gen9Game,
  press: 'click' | 'enter' = 'click',
): Promise<Page> {
  tabs = await openTabs(browser, script, [servers.showdown, ORIGIN], {
    // The dev server's hot reload socket.
    sockets: [`ws://localhost:5178/`],
  })
  const showdown = await showdownTab(tabs)
  await feed(showdown, game)
  const page = await tabs.open(`${ORIGIN}${PAGE}`)
  await page.waitForFunction(() => (globalThis as unknown as AddonScope).irvAddon !== undefined)
  await expect(page.locator('#join')).toBeEnabled()
  if (press === 'click') await page.locator('#join').click()
  else {
    await page.locator('#join').focus()
    await page.keyboard.press('Enter')
  }
  return page
}

/** Alice's battle at her first request for a move. */
function battle(format: string, p1 = teams().p1): Gen9Game {
  const game = new Gen9Game({ ...teams(), p1 }, format)
  game.choose('team 1', 'team 1')
  return game
}

const teams = () => ({
  p1: [setOf('Mewtwo', ['Psystrike', 'Splash']), setOf('Snorlax', ['Splash'])],
  p2: [setOf('Snorlax', ['Splash']), setOf('Gengar', ['Splash'], 1)],
})

test('shows the steps, the keys and a line before any battle', async ({ page }) => {
  await page.goto(PAGE)
  await expect(page.locator('#status')).toHaveText(
    'Pick your US Emerald dump, then press Join my battle.',
  )
  await expect(page.locator('#live-steps')).toContainText('Pick your lead there too')
  await expect(page.locator('#join')).toBeDisabled()
})

test('offers the add-on when it is missing', async ({ page }) => {
  await page.goto(PAGE)
  await expect(page.locator('#link')).toHaveText(SAID.noAddon, { timeout: 10_000 })
  await expect(page.locator('#live-install a')).toHaveAttribute('href', /addon\.user\.js$/)
})

test('draws its key table from the keys it reads', async ({ page }) => {
  await page.goto(PAGE)
  const rows = page.locator('#keys-body tr')
  await expect(rows).toHaveCount(8)
  const texts = await page.locator('#keys-body td').allTextContents()
  const cells = [0, 3, 6, 9, 12, 15, 18, 21].map((at) => texts.slice(at, at + 2))
  expect(cells).toEqual([
    ['Arrow up', 'Up'],
    ['Arrow down', 'Down'],
    ['Arrow left', 'Left'],
    ['Arrow right', 'Right'],
    ['X', 'A'],
    ['Z', 'B'],
    ['Enter', 'Start'],
    ['Backspace', 'Select'],
  ])
})

test('ends a file that is no Emerald in a sentence on the page', async ({ page }) => {
  await page.goto(PAGE)
  await page.locator('#dump').setInputFiles({
    name: 'not-emerald.gba',
    mimeType: 'application/octet-stream',
    buffer: Buffer.alloc(4096, 7),
  })
  await expect(page.locator('#status')).toHaveText(
    'This file is not US Emerald. Pick your US Emerald dump.',
    { timeout: 30_000 },
  )
})

test('refuses a Gen 8 battle at turn 1 by its number', async ({ browser }) => {
  const page = await joined(browser, battle('gen8ou'))
  await expect(page.locator('#status')).toHaveText(
    `Emerald plays Gen 9 battles live, and this one is Gen 8. ${REFUSAL_PLAY_THERE}`,
    { timeout: 20_000 },
  )
})

test('refuses a team with Illusion by the Pokémon that hides', async ({ browser }) => {
  const fox = { ...setOf('Zoroark', ['Splash']), ability: 'Illusion' }
  const page = await joined(browser, battle('gen9customgame', [setOf('Mewtwo', ['Splash']), fox]))
  await expect(page.locator('#status')).toHaveText(
    `Emerald cannot follow Zoroark: Illusion hides it in the log. ${REFUSAL_PLAY_THERE}`,
    { timeout: 20_000 },
  )
})

test('asks for the dump when a battle at turn 1 starts before it', async ({ browser }) => {
  const page = await joined(browser, battle('gen9ou'))
  await expect(page.locator('#status')).toHaveText(
    'Your battle is at turn 1. Pick your Emerald dump to play it here.',
    { timeout: 20_000 },
  )
})

// Scene: no game runs, so Enter on the focused Join button is the browser's and presses it.
test('lets Enter press the Join button while no game runs', async ({ browser }) => {
  const page = await joined(browser, battle('gen8ou'), 'enter')
  await expect(page.locator('#status')).toContainText('Gen 8', { timeout: 20_000 })
})

// Scene: the battle came before the dump, and the dump's field kept the focus after the pick.
test('gives the focus back once the dump is taken', async ({ browser }) => {
  test.skip(missingForModule().length > 0, 'no dump or build outputs')
  test.setTimeout(120_000)
  const page = await joined(browser, battle('gen9ou'))
  await page.locator('#dump').focus()
  await page.locator('#dump').setInputFiles(DUMP)
  await expect(page.locator('#status')).toHaveText('Your battle is ready. Starting Emerald.', {
    timeout: 60_000,
  })
  await expect(page.locator('#dump')).not.toBeFocused()
})
