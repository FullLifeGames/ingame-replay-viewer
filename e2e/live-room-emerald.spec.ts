// Emerald's page in a frame over Showdown's scene (#248), in Chromium and in Firefox, without the
// dump: what the player sees before there is a game. A page of another origin stands for Showdown's
// (live-room-parent.ts). The specs with the real module are live-room-emerald-play.spec.ts and
// live-room-emerald-sound.spec.ts.
import { expect, test } from '@playwright/test'

import { openEmerald, PICK_LINE, startEmeraldParent } from './live-room-emerald-page.ts'
import { chooseFile, PLAIN_HOST, type RoomPage, values, words } from './live-room-parent.ts'

let showdown: Awaited<ReturnType<typeof startEmeraldParent>>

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
  showdown = await startEmeraldParent()
})

test.afterAll(() => {
  showdown.close()
})

const NOT_EMERALD = 'This file is not US Emerald. Pick your US Emerald game file.'

async function asks({ game }: RoomPage): Promise<void> {
  await expect(game.locator('#room-pick p').first()).toHaveText(PICK_LINE)
  await expect(game.getByRole('button', { name: 'Pick your game file' })).toBeVisible()
}

test("shows Emerald's bar and prompt, and asks again for a file of another game", async ({
  page,
}) => {
  const room = await openEmerald(page, showdown.origin)
  const { game } = room
  await asks(room)
  await expect(game.locator('#room-bar')).toContainText('Emerald')
  for (const name of ["Back to Showdown's view", 'Turn the sound off', 'Full screen']) {
    await expect(game.getByRole('button', { name, exact: true })).toBeVisible()
  }
  await expect(game.getByRole('link', { name: 'Licences' })).toBeVisible()
  for (const part of ['h1', '#live-steps', '#keys', '#join', '#beside']) {
    await expect(game.locator(part), part).toBeHidden()
  }

  await chooseFile(room, 'other.gba', Buffer.alloc(4096, 7))
  const refusal = game.locator('#room-pick #status')
  await expect(refusal).toHaveText(NOT_EMERALD, { timeout: 30_000 })
  await page.waitForTimeout(1200)
  await expect(refusal).toHaveText(NOT_EMERALD)
  await asks(room)
  // Nothing left the Showdown tab, and the browser kept nothing for the next battle.
  expect(await values(page)).toEqual({})
  await page.reload()
  await asks(room)
  expect(room.faults).toEqual([])
})

test('says why a browser without suspension cannot play, and offers to close', async ({ page }) => {
  await page.addInitScript('if (window !== window.top) delete WebAssembly.Suspending')
  const room = await openEmerald(page, showdown.origin)
  const { game } = room
  await expect(game.locator('#room-note p')).toHaveText(
    'This browser cannot run the game in a frame of another page. ' +
      'Firefox 153, Chrome 137 and their later versions can.',
  )
  await expect(game.locator('#room-pick')).toBeHidden()
  await game.getByRole('button', { name: 'Close the game' }).click()
  await expect.poll(() => words(page)).toEqual(['close'])
  expect(room.faults).toEqual([])
})

test('asks for the file under a Showdown page over plain http', async ({ page }) => {
  const room = await openEmerald(page, showdown.plain)
  const secure = await room.game
    .locator('html')
    .evaluate(() => (globalThis as unknown as { isSecureContext: boolean }).isSecureContext)
  expect(secure).toBe(false)
  await asks(room)
  await page.waitForTimeout(1200)
  await expect(room.game.locator('#room-note')).toBeHidden()
  expect(room.faults).toEqual([])
})
