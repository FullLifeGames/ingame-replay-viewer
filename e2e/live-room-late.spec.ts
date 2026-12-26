// Our live page in Showdown's battle room in a battle past turn 1, as after a reload of Showdown's
// page (#260), in Chromium and in Firefox, without the dump: a drawn picture stands for the game
// (live-room-page.ts), so the page stays on its way to the turn, under its own cover.
import { expect, test } from '@playwright/test'
import type { ViteDevServer } from 'vite'

import { startGen5Server } from '../scripts/gen5-serve.ts'
import { FirstUnknownError } from '../src/live/first-unknown.ts'
import { CATCHING_UP, errorLine } from '../src/web/gen5/live-words.ts'
import { START_SOUND } from '../src/web/gen5/room-note.ts'
import { roomWords } from '../src/web/live/room-words.ts'
import { battleTo, disguisedNow, joinedNow } from './live-gen5-tabs.ts'
import {
  fake,
  hearBattle,
  openRoom,
  pickFile,
  type RoomPage,
  startShowdownPage,
} from './live-room-page.ts'
import { words } from './live-room-parent.ts'

let gen5: ViteDevServer
let showdown: Awaited<ReturnType<typeof startShowdownPage>>
let room: RoomPage

test.describe.configure({ timeout: 120_000 })

test.beforeAll(async () => {
  gen5 = await startGen5Server()
  showdown = await startShowdownPage()
})

test.afterAll(async () => {
  showdown.close()
  await gen5.close()
})

// Scene: the player reloaded Showdown at turn 3 and pressed the button again (#260). The game here
// never gets there, so the page stays on its way.
test('goes to the turn of a battle past turn 1 under a cover', async ({ page }) => {
  room = await openRoom(page, showdown.origin, { covered: true })
  const { game } = room
  await pickFile(room)
  await hearBattle(page, joinedNow(battleTo(3).game))
  await expect(game.locator('#cover')).toBeVisible({ timeout: 30_000 })
  await expect(game.locator('#cover-words')).toHaveText('Going to turn 3')
  await expect(game.locator('#room-where')).toHaveText(roomWords(CATCHING_UP))
  await expect.poll(async () => (await fake(room)).gain).toBe(0)
  // The add-on leaves Showdown's buttons free until the page has a game to show.
  await expect.poll(async () => (await words(page)).at(-1)).toBe('waiting')
  expect(room.faults).toEqual([])
})

// Scene: the same without the first request that the page keeps, and the log cannot give it back.
test('says why it cannot go to the turn, and offers the close', async ({ page }) => {
  room = await openRoom(page, showdown.origin)
  const { game } = room
  await pickFile(room)
  await hearBattle(page, disguisedNow(battleTo(3).game, 'Keldeo'))
  const why = errorLine(new FirstUnknownError('disguise', 'Keldeo'))
  await expect(game.locator('#room-note p')).toHaveText(roomWords(why), { timeout: 30_000 })
  await expect(game.locator('#game canvas')).toHaveCount(0)
  await expect.poll(async () => (await words(page)).at(-1)).toBe('show')
  await expect(game.getByRole('button', { name: 'Close the game' })).toBeVisible()
})

// Scene: the same as the first, in a browser that holds the sound until a press.
test('asks for the press that starts the sound over the cover', async ({ page }) => {
  room = await openRoom(page, showdown.origin, { covered: true, held: true })
  const { game } = room
  await pickFile(room)
  await hearBattle(page, joinedNow(battleTo(3).game))
  const note = game.locator('#room-note')
  await expect(note.locator('p')).toHaveText(START_SOUND, { timeout: 30_000 })
  await expect(game.locator('#cover')).toBeVisible()
  await expect.poll(async () => (await words(page)).at(-1)).toBe('show')
  await note.click()
  await expect(note).toBeHidden()
  await expect.poll(async () => (await words(page)).at(-1)).toBe('waiting')
})
