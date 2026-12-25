// The game file that the browser keeps for the frame in Showdown's battle room (#247), in Chromium
// and in Firefox, without the dump: the made-up file of live-room-page.ts stands for it, a file
// with a game code in its header and nothing of a game. A second battle is the stand-in's page
// loaded again, with a new frame.
import { expect, type Page, test } from '@playwright/test'
import type { ViteDevServer } from 'vite'

import { startGen5Server } from '../scripts/gen5-serve.ts'
import { HEADER_SIZE } from '../src/gen5/nds-header.ts'
import { forgottenLine, keptLine, notKeptLine } from '../src/web/live/room-kept.ts'
import { KEPT_DATABASE } from '../src/web/kept-name.ts'
import { header } from './gen5-fake-core.ts'
import { battleTo, GEN5 } from './live-gen5-tabs.ts'
import {
  fake,
  hearBattle,
  openRoom,
  pickFile,
  placeFrame,
  type RoomPage,
  startGame,
  startShowdownPage,
} from './live-room-page.ts'
import { PLAIN_HOST } from './live-room-parent.ts'

let gen5: ViteDevServer
let showdown: Awaited<ReturnType<typeof startShowdownPage>>

test.describe.configure({ timeout: 120_000 })

test.use({
  launchOptions: async ({ browserName }, use) => {
    await use(
      browserName === 'firefox'
        ? { firefoxUserPrefs: { 'network.dns.localDomains': PLAIN_HOST } }
        : { args: [`--host-resolver-rules=MAP ${PLAIN_HOST} 127.0.0.1`] },
    )
  },
})

test.beforeAll(async () => {
  gen5 = await startGen5Server()
  showdown = await startShowdownPage()
})

test.afterAll(async () => {
  showdown.close()
  await gen5.close()
})

const nameButton = ({ game }: RoomPage) =>
  game.getByRole('button', { name: 'Black 2', exact: true })
const panel = ({ game }: RoomPage) => game.locator('#room-kept')
const forget = ({ game }: RoomPage) => game.getByRole('button', { name: 'Forget the game file' })

/** The next battle: the page around the frame loads again, and its frame with it. */
async function nextBattle(room: RoomPage): Promise<void> {
  await room.page.reload()
  await placeFrame(room.page, 900, false)
  await expect(room.game.locator('#room-back')).toBeEnabled({ timeout: 60_000 })
}

/** The battle reaches turn 1 and the game draws, with no press in the frame. */
async function playsByItself(room: RoomPage): Promise<void> {
  await hearBattle(room.page, battleTo(1).messages)
  await expect(room.game.locator('#game canvas')).toBeVisible({ timeout: 30_000 })
  await expect(room.game.locator('#room-pick')).toBeHidden()
  await expect(room.game.locator('#room-reading')).toBeHidden()
}

test('keeps the picked file and takes it at the next battle without a press', async ({ page }) => {
  const room = await openRoom(page, showdown.origin)
  await expect(nameButton(room)).toBeDisabled()
  await startGame(room)
  await expect(nameButton(room)).toBeEnabled()
  await nextBattle(room)
  await playsByItself(room)

  await nameButton(room).click()
  await expect(panel(room).locator('p')).toHaveText(keptLine('Black 2'))
  await expect(forget(room)).toBeVisible()
  await expect(room.game.getByRole('link', { name: 'Licences' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(panel(room)).toBeHidden()
  await nameButton(room).click()
  await nameButton(room).click()
  await expect(panel(room)).toBeHidden()
  expect(room.faults).toEqual([])
})

test('asks again after "Forget the game file", while the game plays on', async ({ page }) => {
  const room = await openRoom(page, showdown.origin)
  await startGame(room)
  await nameButton(room).click()
  await forget(room).click()
  await expect(panel(room).locator('p')).toHaveText(forgottenLine('Black 2'))
  await expect(forget(room)).toBeHidden()
  await expect(room.game.locator('#game canvas')).toBeVisible()
  expect((await fake(room)).gain).toBe(0.5)
  await nextBattle(room)
  await expect(room.game.locator('#room-pick')).toBeVisible()
  expect(room.faults).toEqual([])
})

test('offers no "Forget" while the game still loads from the kept file', async ({ page }) => {
  const room = await openRoom(page, showdown.origin, { loads: true })
  await pickFile(room)
  // The picked file is not the kept one, so its button stands before the game starts.
  await nameButton(room).click()
  await expect(forget(room)).toBeVisible()
  await nextBattle(room)
  await hearBattle(room.page, battleTo(1).messages)
  await expect(nameButton(room)).toBeEnabled()
  await nameButton(room).click()
  await expect(panel(room).locator('p')).toHaveText(keptLine('Black 2'))
  await expect(forget(room)).toBeHidden()
  // The loader has run: it marks the game's box.
  await expect(room.game.locator('#game')).toHaveAttribute('tabindex', '-1', { timeout: 30_000 })
  await room.game.locator('body').evaluate(() => {
    ;(globalThis as unknown as { fake: { start: () => void } }).fake.start()
  })
  await expect(forget(room)).toBeVisible()
  expect(room.faults).toEqual([])
})

/** Puts a file of zeros where the page keeps the game file. */
async function spoil(page: Page): Promise<void> {
  const frame = page.frames().find((each) => each.url().startsWith(GEN5))
  if (frame === undefined) throw new Error('no frame holds our page')
  await frame.evaluate(`new Promise((resolve, reject) => {
    const open = indexedDB.open('${KEPT_DATABASE}', 1)
    open.onsuccess = () => {
      const action = open.result.transaction('files', 'readwrite')
      action.objectStore('files').put(new File([new Uint8Array(${String(HEADER_SIZE)})], 'zeros'), 'black2')
      action.oncomplete = () => { open.result.close(); resolve() }
      action.onabort = () => reject(action.error)
    }
    open.onerror = () => reject(open.error)
  })`)
}

test('deletes a kept file that fails the check, and asks', async ({ page }) => {
  const room = await openRoom(page, showdown.origin)
  await startGame(room)
  await expect(nameButton(room)).toBeEnabled()
  await spoil(page)
  await nextBattle(room)
  await expect(room.game.locator('#room-pick')).toBeVisible()
  await expect(room.game.locator('#room-pick #status')).toHaveText(
    'Waiting for your battle to reach turn 1.',
  )
  await expect(nameButton(room)).toBeDisabled()
  expect(room.faults).toEqual([])
})

test('plays on and says nothing where the browser refuses storage', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(globalThis, 'indexedDB', {
      get: () => {
        throw new Error('this frame gets no storage')
      },
    })
  })
  const room = await openRoom(page, showdown.origin)
  await startGame(room)
  await page.waitForTimeout(1000)
  await expect(nameButton(room)).toBeDisabled()
  await nextBattle(room)
  await expect(room.game.locator('#room-pick')).toBeVisible()
  expect(room.faults).toEqual([])
})

test('plays on and says so in the panel where the write fails', async ({ page }) => {
  await page.addInitScript(() => {
    const { IDBObjectStore } = globalThis as unknown as {
      IDBObjectStore: { prototype: { put: () => never } }
    }
    IDBObjectStore.prototype.put = () => {
      throw new Error('the disk is full')
    }
  })
  const room = await openRoom(page, showdown.origin)
  await startGame(room)
  await nameButton(room).click()
  await expect(panel(room).locator('p')).toHaveText(notKeptLine('Black 2'))
  await expect(forget(room)).toBeHidden()
  await nextBattle(room)
  await expect(room.game.locator('#room-pick')).toBeVisible()
  expect(room.faults).toEqual([])
})

test('keeps nothing in a tab of its own, and asks there as before', async ({ page }) => {
  await page.goto(`${GEN5}/?live=1`)
  const field = page.locator('#dump')
  await field.setInputFiles({
    name: 'game.nds',
    mimeType: 'application/octet-stream',
    buffer: header(),
  })
  await expect(field).toBeDisabled()
  await page.waitForTimeout(1000)
  expect(await page.evaluate('indexedDB.databases().then((found) => found.length)')).toBe(0)
  await page.reload()
  await expect(field).toBeEnabled()
  await expect(page.locator('#room-bar')).toBeHidden()
})
