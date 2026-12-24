// The jump to a turn (#217) on the viewer. Without the dump: the turn row, a link's turn and the
// line for a turn past the end. With the dump and the module: 994086 at 2x jumps forward and back,
// during a pause, past the end and to the other side, and a battle of three turns steps back after
// END. While a jump goes to its turn, the last picture stays and no sample is written. A route
// answers for Showdown, and no other request leaves the machine. With IRV_JUMP_PICTURES set to a
// folder, the run test writes pictures of the page there, below the file pickers. They show the
// game, which is ROM-derived, so the folder stays outside the tracked tree (ADR 0002).
import { availableParallelism, loadavg } from 'node:os'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'

import { WASM_BUILD_STEPS } from '../scripts/wasm-link.ts'
import { differ, frame } from './frames.ts'
import { labelOf } from './page-text.ts'
import { guardRequests } from './requests.ts'
import { loadReplay, routeShowdown, showdownUrl } from './showdown.ts'
import { DUMP, finished, missingForModule, report, status, waitFor } from './wasm-hook.ts'

const ID = 'smogtours-gen3ou-994086'
const LINK = showdownUrl(ID).replace('.json', '')
/** A battle of three turns, which reaches END soon. */
const SHORT = 'gen7ou-2721145220'
const PICTURES = process.env.IRV_JUMP_PICTURES

test.use(PICTURES === undefined ? {} : { deviceScaleFactor: 2 })

const field = (page: Page) => page.getByRole('spinbutton', { name: 'Turn', exact: true })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

/** The page from the speed control to the foot of the game; the pickers above it stay out. */
async function picture(page: Page, name: string): Promise<void> {
  if (PICTURES === undefined) return
  // The boxes count from the window and the clip from the page: at the top they agree.
  await page.evaluate('window.scrollTo(0, 0)')
  const top = await page.locator('#speed').boundingBox()
  const game = await page.locator('#screen').boundingBox()
  const width = page.viewportSize()?.width
  if (top === null || game === null || width === undefined) throw new Error('nothing to show')
  const clip = { x: 0, y: top.y - 8, width, height: game.y + game.height - top.y + 16 }
  await page.screenshot({ path: join(PICTURES, `jump-${name}.png`), fullPage: true, clip })
}

async function read(page: Page) {
  const now = await status(page)
  if (now === undefined) throw new Error('the page has no run')
  return now
}

/** Waits until the run of the last press shows its turn, and reports how long it took. */
async function arrives(page: Page, turn: number): Promise<void> {
  await expect(page.locator('#panel-turn')).toHaveText(`Turn ${String(turn)}`, { timeout: 60_000 })
  // The panel may tell the turn one animation frame before the page's clock starts.
  const now = await waitFor(page, (run) => run.openedMs !== undefined, 10_000, 100)
  const loadPerCore = (loadavg()[0] ?? 0) / availableParallelism()
  report({ turn, openedMs: Math.round(now.openedMs ?? Number.NaN), loadPerCore })
  expect(now.openedMs).toBeLessThan(10_000)
}

/**
 * Looks on each animation frame while the next run goes to its turn, and keeps its frame count, its
 * written samples and a hash of the canvas in `irvJumpSeen`. A screenshot takes about as long as the
 * opening, so the page reads itself. The e2e's tsconfig knows no DOM, so the script is text.
 */
const WATCH = `(() => {
  const seen = (window.irvJumpSeen = [])
  const status = () => window.irvWasmViewer.status()
  const started = status().runs.started
  const canvas = document.getElementById('screen')
  const context = canvas.getContext('2d')
  const look = () => {
    const run = status()
    if (run.runs.started > started) {
      if (run.opening === 0) return
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
      const colours = new Set()
      let hash = 0
      for (let at = 0; at < data.length; at += 4) {
        const colour = (data[at] << 16) | (data[at + 1] << 8) | data[at + 2]
        colours.add(colour)
        hash = (Math.imul(hash, 31) + colour) | 0
      }
      // Only a look that the opening outlasted counts.
      if (status().opening > 0) {
        seen.push({ frame: run.frame, written: run.audio.written, hash, colours: colours.size })
      }
    }
    requestAnimationFrame(look)
  }
  requestAnimationFrame(look)
})()`

interface Look {
  readonly frame: number
  readonly written: number
  readonly hash: number
  readonly colours: number
}

/** While it went: one picture stayed, and the run had shown no frame and written no sample. */
async function wentUnseen(page: Page): Promise<void> {
  const seen = await page.evaluate<Look[]>('window.irvJumpSeen')
  report({ looks: seen.length })
  expect(seen.length).toBeGreaterThan(5)
  const [first] = seen
  expect(first?.colours).toBeGreaterThan(4)
  for (const look of seen) {
    expect(look).toEqual({ frame: 0, written: 0, hash: first?.hash, colours: first?.colours })
  }
}

test('the turn row rests, and a link or a press names its turn', async ({ page, baseURL }) => {
  const requests = await guardRequests(page, baseURL)
  await routeShowdown(page, ID)
  let release: () => void = () => undefined
  const released = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(/smogtours-gen3ou-994052\.json/, async (route) => {
    await released
    await route.continue()
  })
  await page.goto('/')
  const row = page.getByRole('form', { name: 'Jump to a turn' })
  const steps = [button(page, 'Previous turn'), button(page, 'Next turn')]
  const line = page.getByRole('status')
  await expect(row).toBeVisible()
  for (const control of [field(page), button(page, 'Go'), ...steps]) {
    await expect(control).toBeDisabled()
  }
  release()
  await expect(field(page)).toBeEnabled()
  await expect(field(page)).toHaveValue('')

  const label = labelOf(ID)
  await loadReplay(page, `${LINK}?turn=31`)
  await expect(line).toHaveText(`Picked ${label}, from turn 31. Press Start to play it.`)
  await expect(field(page)).toHaveValue('31')
  // The steps belong to a run, and there is none.
  for (const step of steps) await expect(step).toBeDisabled()
  const near = await page.locator('#panel-near').innerText()

  await loadReplay(page, `${LINK}?p2&turn=31`)
  await expect(page.locator('#panel-far')).toHaveText(near.replace('Near side', 'Far side'))
  await expect(line).toHaveText(`Picked ${label}, from turn 31. Press Start to play it.`)
  await expect(field(page)).toHaveValue('31')

  await loadReplay(page, `${LINK}?turn=999`)
  await expect(line).toHaveText(
    `Picked ${label}. It ends in turn 54, so it has no turn 999. Press Start to play it from the beginning.`,
  )
  await expect(field(page)).toHaveValue('')

  // Go past the end: the browser answers at the field, and the status line says it too (#242).
  await field(page).fill('999')
  await button(page, 'Go').click()
  await expect(line).toHaveText(`${label} ends in turn 54, so it has no turn 999.`)
  await expect(field(page)).toHaveValue('999')

  // Start takes no turn that is not whole, and no negative one: the browser answers at the field.
  const said = await line.innerText()
  for (const text of ['1.5', '-3']) {
    await field(page).fill(text)
    await button(page, 'Start').click()
    await expect(field(page)).toBeFocused()
    await expect(field(page)).toHaveValue(text)
    await expect(line).toHaveText(said)
  }

  await field(page).fill('5')
  await button(page, 'Go').click()
  await expect(line).toHaveText('Pick your US Emerald dump first, then press Start.')
  expect(requests.filter((request) => request !== `GET ${showdownUrl(ID)}`)).toEqual([])
})

/** Start at 2x, Enter on turn 31, then the steps. */
async function forwardAndBack(page: Page): Promise<void> {
  await page.getByLabel('2x').check()
  await button(page, 'Start').click()
  await waitFor(page, (run) => run.turn >= 1, 180_000)
  await picture(page, 'rest')

  await field(page).fill('31')
  await page.evaluate(WATCH)
  await field(page).press('Enter')
  await expect(page.getByRole('status')).toHaveText(`Running ${labelOf(ID)} from turn 31.`)
  await expect(page.locator('#panel-turn')).toHaveText('Going to turn 31')
  await picture(page, 'during')
  await arrives(page, 31)
  await wentUnseen(page)
  await waitFor(page, (run) => run.audio.written > 0, 10_000, 100)
  await expect(field(page)).toHaveValue('')
  await expect(page.locator('#pause')).toBeFocused()
  await expect(page.getByLabel('2x')).toBeChecked()
  expect(await read(page)).toMatchObject({ speed: '2x', paused: false, runs: { live: 1 } })
  await picture(page, 'after')

  await button(page, 'Next turn').click()
  await expect(button(page, 'Next turn')).toBeFocused()
  await arrives(page, 32)
  await button(page, 'Previous turn').click()
  await expect(button(page, 'Previous turn')).toBeFocused()
  await arrives(page, 31)
}

/** Pause, Go to turn 12, Play: the turn's first picture stands, then goes on with sound. */
async function jumpInPause(page: Page): Promise<void> {
  const pause = page.locator('#pause')
  await pause.click()
  await expect(pause).toHaveText('Play')
  const before = await frame(page)
  await field(page).fill('12')
  await button(page, 'Go').click()
  await arrives(page, 12)
  await expect(pause).toBeFocused()
  await expect(pause).toHaveText('Play')
  const held = await read(page)
  const stands = await frame(page)
  expect(held).toMatchObject({ paused: true, opening: 0 })
  expect(differ(before, stands)).toBe(true)
  await page.waitForTimeout(500)
  expect(await read(page)).toMatchObject({
    frame: held.frame,
    audio: { written: held.audio.written },
  })

  await pause.click()
  await waitFor(page, (run) => run.frame > held.frame + 60, 30_000, 100)
  const played = await read(page)
  expect(played.audio.written).toBeGreaterThan(held.audio.written)
  expect(played.audio.rms).toBeGreaterThan(0)
  expect(played.audio.state).toBe('running')
}

/** A turn past the end, and a flip that keeps its turn and its pause. */
async function pastTheEndAndFlip(page: Page): Promise<void> {
  const before = await read(page)
  await expect(field(page)).toHaveAttribute('max', '54')
  await field(page).fill('99')
  await button(page, 'Go').click()
  // The browser answers at the field, the status line says why, and the game plays on.
  await expect(page.getByRole('status')).toHaveText(
    `${labelOf(ID)} ends in turn 54, so it has no turn 99.`,
  )
  await expect(field(page)).toHaveValue('99')
  await waitFor(page, (run) => run.frame > before.frame + 30, 30_000, 100)
  expect((await read(page)).runs.started).toBe(before.runs.started)

  await page.locator('#pause').click()
  const turn = await page.locator('#panel-turn').innerText()
  const near = await page.locator('#panel-near').innerText()
  await button(page, 'Watch from the other side').click()
  await expect(page.locator('#panel-far')).toHaveText(near.replace('Near side', 'Far side'))
  await waitFor(page, (run) => run.runs.started === before.runs.started + 1, 30_000, 100)
  await expect(page.getByRole('status')).toHaveText(
    `Running ${labelOf(ID)} from ${turn.toLowerCase()}.`,
  )
  await expect(page.locator('#panel-turn')).toHaveText(turn, { timeout: 60_000 })
  expect(await read(page)).toMatchObject({ speed: '2x', paused: true, runs: { live: 1 } })
}

/** The short battle to END at fast, then Previous turn, and Next turn to the last one. */
async function stepsAfterEnd(page: Page): Promise<void> {
  await page.locator('#test-replay').selectOption(SHORT)
  // The page shows another replay than the game holds.
  await expect(button(page, 'Previous turn')).toBeDisabled()
  await expect(button(page, 'Next turn')).toBeDisabled()
  await expect(field(page)).toHaveValue('')
  await page.getByLabel('Fast').check()
  await button(page, 'Start').click()
  await expect(page.getByRole('status')).toHaveText(`Running ${labelOf(SHORT)}.`)
  await finished(page, 180_000)
  await expect(page.getByLabel('1x')).toBeChecked()

  await button(page, 'Previous turn').click()
  await arrives(page, 2)
  await button(page, 'Next turn').click()
  await arrives(page, 3)
  await expect(button(page, 'Next turn')).toBeDisabled()
  // The step came to rest with the focus on it, which goes to the field.
  await expect(field(page)).toBeFocused()
  await expect(button(page, 'Previous turn')).toBeEnabled()
}

test('a jump goes forward and back, waits out a pause and keeps its turn', async ({
  page,
  baseURL,
}) => {
  const missing = missingForModule()
  test.skip(
    missing.length > 0,
    `missing ${missing.join(', ')}; run ${WASM_BUILD_STEPS}, or set IRV_BASE_ROM`,
  )
  test.setTimeout(600_000)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const requests = await guardRequests(page, baseURL)
  await page.goto('/')
  await page.getByLabel('Your US Emerald (stays in this tab)').setInputFiles(DUMP)
  await expect(page.getByRole('status')).toHaveText(/^Your dump is US Emerald/, {
    timeout: 180_000,
  })
  await page.locator('#test-replay').selectOption(ID)

  await test.step('forward and back', () => forwardAndBack(page))
  await test.step('a jump in a pause', () => jumpInPause(page))
  await test.step('past the end, and the other side', () => pastTheEndAndFlip(page))
  if (PICTURES !== undefined) {
    await page.setViewportSize({ width: 900, height: 900 })
    await picture(page, 'narrow')
    await page.setViewportSize({ width: 1280, height: 720 })
  }
  await test.step('steps after END', () => stepsAfterEnd(page))
  expect(errors).toEqual([])
  expect(requests).toEqual([])
})
