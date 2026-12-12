// The Emerald live page at /live/emerald/ in Chromium (#193). Most tests need no dump: the page
// before a battle, the add-on's refusals at turn 1 by name, a file that is no Emerald, and the key
// table. The last ones play with the dump: Alice wins a Gen 9 OU battle by the keys of the page
// (live-emerald-battle.ts), and a run that fails gives the page back. The add-on runs in a Showdown stand-in tab and on the page, through the script manager's
// stand-in (live-tabs.ts), and the Showdown messages come from @pkmn/sim. The page's own server is
// the dev server on the lane's e2e port; no request leaves the two origins.
import { expect, type Page, test } from '@playwright/test'

import { addonHeader, bundleAddon } from '../scripts/live-addon.ts'
import { ISOLATION } from '../scripts/gen5-files.ts'
import { Gen9Game, setOf } from '../src/gen3/live-sim-testing.ts'
import { SAID } from '../src/web/practice/live-said.ts'
import { WASM_FILES } from '../src/web/wasm/files.ts'
import { bagKeys, moveKeys, switchKeys } from '../scripts/wasm-run-choose-keys.ts'
import {
  EmeraldBattle,
  emeraldWords,
  feed,
  showdownTab,
  watchStart,
} from './live-emerald-battle.ts'
import { openTabs, startTabServers, type Tabs } from './live-tabs.ts'
import { DUMP, missingForModule } from './wasm-hook.ts'

const PAGE = '/live/emerald/'
const ORIGIN = 'http://localhost:5178'
const REFUSAL_PLAY_THERE = 'Play it in your Showdown tab.'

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

/** Alice's battle in two tabs: the Emerald page with the add-on, which joined it, and the Showdown
 * tab that holds it. */
async function opened(
  browser: Parameters<typeof openTabs>[0],
  game: Gen9Game,
  press: 'click' | 'enter' = 'click',
) {
  tabs = await openTabs(browser, script, [servers.showdown, ORIGIN], {
    // The dev server's hot reload socket.
    sockets: [`ws://localhost:5178/`],
  })
  await watchStart(tabs)
  const showdown = await showdownTab(tabs, servers.showdown)
  const more = await feed(showdown, game)
  const page = await tabs.open(`${ORIGIN}${PAGE}`)
  await page.waitForFunction(() => (globalThis as unknown as AddonScope).irvAddon !== undefined)
  await expect(page.locator('#join')).toBeEnabled()
  if (press === 'click') await page.locator('#join').click()
  else {
    await page.locator('#join').focus()
    await page.keyboard.press('Enter')
  }
  return { page, battle: new EmeraldBattle(showdown, page, game, more) }
}

/** The Emerald page alone, for a battle that the test does not go on with. */
const joined = async (...args: Parameters<typeof opened>): Promise<Page> =>
  (await opened(...args)).page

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

/** Alice's Mewtwo wins against three Pokémon of level 1, the last one a trapper. */
const trapped = () => ({
  p1: [setOf('Mewtwo', ['Psystrike', 'Splash']), setOf('Snorlax', ['Splash'])],
  p2: [
    setOf('Snorlax', ['Splash'], 1),
    setOf('Gengar', ['Splash'], 1),
    { ...setOf('Dugtrio', ['Splash'], 1), ability: 'Arena Trap' },
  ],
})

/** The line the game prints before its last menu. */
const printed = (line: string) => [
  { op: 'print', text: line },
  expect.objectContaining({ op: 'choose' }) as unknown,
]

/** The Bag prints a line and opens the menu again; then a move by keys plays in the simulator. */
async function bagThenMove(battle: EmeraldBattle): Promise<void> {
  await battle.menu(1)
  await battle.press(bagKeys(), '1-bag')
  const rqid = await battle.menu(2)
  const { BAG_LINE } = await emeraldWords()
  expect((await battle.given()).slice(-2)).toEqual(printed(BAG_LINE))
  expect((await battle.look()).choices).toEqual([])
  await battle.press(moveKeys(0, false), '2-move')
  const choice = await battle.sent()
  expect(choice).toBe(`move 1|${rqid}`)
  expect(await battle.serve('p1', choice)).toBe(true)
  await battle.serve('p2', 'move 1')
  expect(battle.game.live.p1.log).toContain('|faint|p2a: Snorlax')
  await battle.serve('p2', 'switch 2')
}

/** START turns Tera on in the move menu, and the move goes out with it. */
async function teraMove(battle: EmeraldBattle): Promise<void> {
  const rqid = await battle.menu(3)
  await battle.press(moveKeys(0, true), '3-tera')
  const choice = await battle.sent()
  expect(choice).toBe(`move 1 terastallize|${rqid}`)
  expect(await battle.serve('p1', choice)).toBe(true)
  await battle.serve('p2', 'move 1')
  expect(battle.game.live.p1.log).toContain('|-terastallize|p1a: Mewtwo|Psychic')
  expect(battle.game.live.p1.log).toContain('|faint|p2a: Gengar')
  await battle.serve('p2', 'switch 3')
}

/** Alice picks in her Showdown tab while the game's menu is open: the menu closes, and the page
 * hands out nothing for it. */
async function pickThere(battle: EmeraldBattle): Promise<void> {
  await battle.menu(4)
  await battle.shot('4-open')
  const before = (await battle.look()).choices
  expect(await battle.serve('p1', await battle.chooseThere('move 2'))).toBe(true)
  await battle.serve('p2', 'move 1')
  await battle.menu(5)
  expect((await battle.look()).choices).toEqual(before)
}

/** Showdown refuses a switch out of Arena Trap: the game prints why and opens the menu again. */
async function refusedSwitch(battle: EmeraldBattle): Promise<void> {
  const before = await battle.menu(5)
  await battle.press(switchKeys({ row: 1, slot: 1, fromTurn: true }), '5-switch')
  const choice = await battle.sent()
  expect(choice).toBe(`switch 2|${before}`)
  expect(await battle.serve('p1', choice)).toBe(false)
  for (const at of [1, 2, 3, 4]) {
    await battle.play(20)
    await battle.shot(`5-refused-${String(at)}`)
  }
  const rqid = await battle.menu(6)
  expect(rqid).not.toBe(before)
  // The game has one apostrophe, which reads back curled.
  const line = 'Can’t switch: The active Pokémon is trapped'
  expect((await battle.given()).slice(-2)).toEqual(printed(line))
}

/** The last move: the page names the winner, and the game plays to its end. */
async function win(battle: EmeraldBattle, page: Page): Promise<void> {
  await battle.press(moveKeys(0, false), '6-last')
  expect(await battle.serve('p1', await battle.sent())).toBe(true)
  await battle.serve('p2', 'move 1')
  await expect(page.locator('#link')).toHaveText(SAID.won('Alice'))
  await battle.play(400)
  await battle.shot('7-win-1')
  await expect
    .poll(async () => (await battle.look()).status?.finished, { timeout: 180_000 })
    .toBe(true)
  await battle.shot('7-win-2')
  expect((await battle.look()).progress).toEqual({ phase: 'ended' })
  expect((await battle.given()).at(-1)?.op).toBe('end')
  await expect(page.locator('#join')).toBeEnabled()
}

// Scene: Alice joins at turn 1 and picks her dump after that. She opens the Bag, wins two turns by
// keys, the second with Tera, picks once in her Showdown tab while Emerald's menu is open, then
// tries to switch out of Arena Trap, which the request only hints at, and wins.
test('plays a Gen 9 OU battle by keys to the win', async ({ browser }) => {
  test.skip(missingForModule().length > 0, 'no dump or build outputs')
  test.setTimeout(20 * 60_000)
  const game = new Gen9Game(trapped(), 'gen9ou')
  game.choose('team 12', 'team 123')
  const { page, battle } = await opened(browser, game)
  await expect(page.locator('#status')).toContainText('Pick your Emerald dump to play it here.', {
    timeout: 20_000,
  })
  await page.locator('#dump').focus()
  await page.locator('#dump').setInputFiles(DUMP)
  await expect
    .poll(async () => (await battle.look()).status?.frame ?? 0, { timeout: 60_000 })
    .toBeGreaterThan(60)
  await test.step('Space pauses nothing', async () => {
    await page.keyboard.press('Space')
    await battle.play(120)
    expect((await battle.look()).status?.paused).toBe(false)
  })
  await test.step('turn 1: the Bag, then a move', () => bagThenMove(battle))
  await test.step('turn 2: Tera and a move', () => teraMove(battle))
  await test.step('turn 3: the Showdown tab picks first', () => pickThere(battle))
  await test.step('turn 4: Showdown refuses a switch', () => refusedSwitch(battle))
  await test.step('the win', () => win(battle, page))
})

// Scene: the game's script is broken, so the worker never starts the game.
test('gives the page back when the run fails', async ({ browser }) => {
  test.skip(missingForModule().length > 0, 'no dump or build outputs')
  test.setTimeout(120_000)
  const { page } = await opened(browser, battle('gen9ou'))
  // The worker's import of the glue goes through the context's routes.
  await page.context().route(`**/${WASM_FILES.glue}`, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: "export default () => Promise.reject(new Error('broken for the test'))",
      headers: ISOLATION,
    }),
  )
  await page.locator('#dump').setInputFiles(DUMP)
  const status = page.locator('#status')
  await expect(status).toContainText('stopped', { timeout: 60_000 })
  const sentence = await status.textContent()
  await expect(page.locator('#join')).toBeEnabled()
  // The page draws on and the player's own lines stay away.
  await page.waitForTimeout(1_000)
  await expect(status).toHaveText(sentence ?? '')
})
