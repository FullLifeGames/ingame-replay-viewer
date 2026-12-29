// Emerald's page in a frame over Showdown's scene (#248), in Chromium and in Firefox, without the
// dump: what the player sees before there is a game. A page of another origin stands for Showdown's
// (live-room-parent.ts). The specs with the real module are live-room-emerald-play.spec.ts and
// live-room-emerald-sound.spec.ts.
import { expect, test } from '@playwright/test'

import { roomWords } from '../src/web/live/room-words.ts'
import { OWN_LINE, SAID, STATE_SAID } from '../src/web/practice/live-said.ts'
import { openEmerald, PICK_LINE, startEmeraldParent } from './live-room-emerald-page.ts'
import { rowsOf } from './live-room-page.ts'
import {
  chooseFile,
  frameWord,
  PLAIN_HOST,
  pressed,
  type RoomPage,
  values,
} from './live-room-parent.ts'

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

test("holds the line of a pick on Showdown whole in Emerald's bar", async ({ page }) => {
  const room = await openEmerald(page, showdown.origin)
  const link = room.game.locator('#room-lines #link')
  await link.evaluate((element, line) => {
    ;(element as unknown as { textContent: string }).textContent = line
  }, roomWords(OWN_LINE))
  const seen = await rowsOf(room, '#link')
  expect(seen.rows).toBeLessThanOrEqual(3)
  expect(seen.above).toBeLessThanOrEqual(0)
  expect(seen.below).toBeLessThanOrEqual(0)
  expect(seen.inBar).toBe(true)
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
  // The sentence brings a cleared frame back.
  await expect.poll(() => frameWord(page)).toBe('show')
  await game.getByRole('button', { name: 'Close the game' }).click()
  await expect.poll(() => pressed(page)).toEqual(['close'])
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

/** The longest lines that Emerald's bar holds: those on the Showdown tab. */
const TAB_LINES = [
  ...[SAID.closed, SAID.gone, SAID.apart, SAID.noAnswer, SAID.lost, SAID.lapsed, SAID.noBattle],
  ...Object.values(SAID.refusals),
  ...Object.values(STATE_SAID),
]

/** The status lines that can stand while the game's place names the turn it goes to (#260). */
const CATCHING_UP_LINES = [
  "Emerald is catching up. Pick on Showdown's buttons meanwhile.",
  'You picked on Showdown. Waiting for the other player.',
  'Your pick stands. Waiting for the other player.',
]

/** What shows of `line` in the bar under a note of the kind `kind`, and how many pixels of it are
 * cut. One call, which puts the page back, so no look of the page comes between. */
const underNote = ({ game }: RoomPage, kind: string, line: string) =>
  game.locator('#room-lines').evaluate(
    (element, [noteKind, text]) => {
      interface Box {
        hidden: boolean
        dataset: { kind?: string | undefined }
        textContent: string
        parentElement: Box
        scrollWidth: number
        clientWidth: number
        scrollHeight: number
        clientHeight: number
        append(child: Box): void
        getClientRects(): { length: number }
      }
      const { document } = globalThis as unknown as {
        document: { getElementById(id: string): Box }
      }
      const lines = element as unknown as Box
      const status = document.getElementById('status')
      const note = document.getElementById('room-note')
      const before = { home: status.parentElement, text: status.textContent }
      const noted = { hidden: note.hidden, kind: note.dataset.kind }
      lines.append(status)
      status.textContent = text
      document.getElementById('link').textContent = ''
      note.hidden = false
      note.dataset.kind = noteKind
      const seen = {
        shows: status.getClientRects().length > 0,
        cut: Math.max(
          lines.scrollHeight - lines.clientHeight,
          status.scrollWidth - status.clientWidth,
        ),
      }
      before.home.append(status)
      status.textContent = before.text
      note.hidden = noted.hidden
      note.dataset.kind = noted.kind
      return seen
    },
    [kind, line] as const,
  )

/** The status line shows whole under the turn on the way, and not under the game's own work. */
async function expectCatchingUp(room: RoomPage): Promise<void> {
  for (const line of CATCHING_UP_LINES) {
    const going = await underNote(room, 'going', line)
    expect(going.shows, line).toBe(true)
    expect(going.cut, line).toBeLessThanOrEqual(0)
    expect((await underNote(room, 'busy', line)).shows, line).toBe(false)
  }
}

// Scene: the player reloaded Showdown in turn 3, and the game's place says "Going to turn 3". The
// note and the line stand in for the game, which needs the dump
// (live-room-emerald-play.spec.ts).
test('shows the catch-up line whole under the turn on the way, above and beside the picture', async ({
  page,
}) => {
  const room = await openEmerald(page, showdown.origin)
  const { game } = room
  await asks(room)
  await expect(game.locator('html')).not.toHaveClass(/bar-beside/)
  await expectCatchingUp(room)
  await page.locator('iframe').evaluate((frame) => {
    Object.assign((frame as unknown as { style: object }).style, {
      width: '636px',
      height: '363px',
    })
  })
  await expect(game.locator('html')).toHaveClass(/bar-beside/)
  await expectCatchingUp(room)
  expect(room.faults).toEqual([])
})

// Scene: the add-on's frame reaches 7 px under Showdown's scene and has a border of 2 px, so below
// the page's bar of 44 px the picture would be 319 px high, a little short of twice the game's size.
// The stand-in's frame has no border, so the spec gives it the size of the page in the add-on's.
test('puts the bar beside the picture where only that gives whole pixels', async ({ page }) => {
  const room = await openEmerald(page, showdown.origin)
  const { game } = room
  await asks(room)
  await page.locator('iframe').evaluate((frame) => {
    Object.assign((frame as unknown as { style: object }).style, {
      width: '636px',
      height: '363px',
    })
  })
  await expect(game.locator('html')).toHaveClass(/bar-beside/)
  await expect
    .poll(async () => {
      const box = await game.locator('#screen').boundingBox()
      return box && [box.width, box.height]
    })
    .toEqual([480, 320])
  const bar = await game.locator('#room-bar').boundingBox()
  const picture = await game.locator('#screen').boundingBox()
  expect(bar?.x).toBeGreaterThanOrEqual((picture?.x ?? 0) + (picture?.width ?? 0))
  for (const id of ['room-back', 'room-sound', 'room-full']) {
    await expect(game.locator(`#${id}`)).toBeInViewport({ ratio: 1 })
  }
  for (const line of TAB_LINES) {
    const cut = await game.locator('#room-lines').evaluate((element, text) => {
      const lines = element as unknown as {
        scrollHeight: number
        clientHeight: number
        querySelector(selector: string): { textContent: string }
      }
      lines.querySelector('#link').textContent = text
      return lines.scrollHeight - lines.clientHeight
    }, roomWords(line))
    expect(cut, line).toBeLessThanOrEqual(0)
  }
  expect(room.faults).toEqual([])
})
