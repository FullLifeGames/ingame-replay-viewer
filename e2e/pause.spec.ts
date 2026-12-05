// The viewer's Pause and Play (#57) in Chromium. Each test reads the user's US Emerald by the
// build's rule and skips without it or without the module. A pause holds the hand-made battle's
// frame, its sound counts and the ring's fill of at least the reserve, Play counts no dry spell
// unless the game worker waited on a run queue past its sleep as long as that fill plays, and Play
// takes the battle to the END frame an unpaused run reaches.
// Start plays a replay picked during a run, and during a pause too, and a Play refused its sound
// after such a pick keeps the pick's line. A mouse click on Start hands the focus to Pause once the
// run begins, so Space pauses that run. Space toggles the pause on the page's body and through the
// focused button, and leaves a focused radio its own use. The tests leave 994086 within its first
// seconds; no request leaves the page.
import { expect, type Page, test } from '@playwright/test'

import { WASM_BUILD_STEPS } from '../scripts/wasm-link.ts'
import { judgeDrySpells } from '../scripts/web-pace.ts'
import { startAccount } from '../scripts/web-sched.ts'
import { labelOf, startsWith } from './page-text.ts'
import { guardRequests } from './requests.ts'
import {
  DUMP,
  finished,
  HAND_MADE,
  handMadeBytes,
  missingForModule,
  playStream,
  REFUSING_AUDIO,
  report,
  ringMs,
  status,
  waitFor,
} from './wasm-hook.ts'

const FIRST = 'smogtours-gen3ou-994052'
const OTHER = 'smogtours-gen3ou-994086'

// The hand-made battle starts through the test hook, with no click, so the page may open its audio.
test.use({ launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } })

const pauseButton = (page: Page) => page.locator('#pause')

/** The current run's status; a test reads it only while a run exists. */
async function read(page: Page) {
  const now = await status(page)
  if (now === undefined) throw new Error('the page has no run')
  return now
}

/**
 * Skips without the dump or the module, opens the viewer and builds the game from the dump. Returns
 * the page's errors and the requests that left it (`guardRequests`); each test ends with both empty.
 */
async function openWithDump(page: Page, baseURL: string | undefined) {
  const missing = missingForModule()
  test.skip(
    missing.length > 0,
    `missing ${missing.join(', ')}; run ${WASM_BUILD_STEPS}, or set IRV_BASE_ROM`,
  )
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const requests = await guardRequests(page, baseURL)
  await page.goto('/')
  // Before the first run the button reads "Pause" and does nothing.
  await expect(pauseButton(page)).toHaveText('Pause')
  await expect(pauseButton(page)).toBeDisabled()
  await page.getByLabel('Your US Emerald (stays in this tab)').setInputFiles(DUMP)
  await expect(page.getByRole('status')).toHaveText(/^Your dump is US Emerald/, {
    timeout: 180_000,
  })
  return { errors, requests }
}

/** Picks the example replay `id`, presses Start and waits for its running line. */
async function startReplay(page: Page, id: string): Promise<void> {
  await page.locator('#test-replay').selectOption(id)
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText(startsWith(`Running ${labelOf(id)}.`), {
    timeout: 60_000,
  })
}

/**
 * Waits until two reads 200 ms apart give the same frame, and returns the later read: the worker
 * may hand over one frame past the held grant before it stands.
 */
async function standing(page: Page) {
  let before = await read(page)
  await expect
    .poll(
      async () => {
        const now = await read(page)
        const same = now.frame === before.frame
        before = now
        return same
      },
      { timeout: 10_000, intervals: [200] },
    )
    .toBe(true)
  return before
}

/**
 * Presses Play on the run held at `held` and reads every 100 ms until the frame passes it, so the
 * judgment covers the first moment of Play and not a second. The ring kept its samples across the
 * pause, so Play counts no dry spell (#57) unless the game worker waited on a run queue past its
 * sleep for as long as that fill plays.
 */
async function playOn(page: Page, held: Awaited<ReturnType<typeof read>>): Promise<void> {
  const endAccount = startAccount()
  await pauseButton(page).click()
  await expect(pauseButton(page)).toHaveText('Pause')
  await waitFor(page, (now) => now.frame > held.frame, 10_000, 100)
  const played = await read(page)
  const account = endAccount()
  expect(played.audio.state).toBe('running')
  const spells = judgeDrySpells({
    held: held.audio.underruns,
    played: played.audio.underruns,
    account,
    fillMs: ringMs(held.audio.written - held.audio.read),
  })
  report({ stream: HAND_MADE, drySpells: spells.line, ...account })
  expect(spells.passes, spells.line).toBe(true)
}

test('Pause holds the hand-made battle at 1x for 3 s, and Play reaches the END of an unpaused run', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(480_000)
  const { errors, requests } = await openWithDump(page, baseURL)
  const handMade = await handMadeBytes()
  const pause = pauseButton(page)

  const unpaused = await test.step('the hand-made battle reaches END at fast', async () => {
    await page.getByLabel('Fast').check()
    await playStream(page, HAND_MADE, handMade)
    const end = await finished(page, 180_000)
    await expect(page.getByLabel('1x')).toBeChecked()
    // A finished battle has nothing left to hold: the button rests as before a run.
    await expect(pause).toHaveText('Pause')
    await expect(pause).toBeDisabled()
    return end.finishedAt
  })

  const held = await test.step('Pause after 3 s at 1x holds the frame and the sound', async () => {
    await playStream(page, HAND_MADE, handMade)
    await page.waitForTimeout(3_000)
    await expect(pause).toHaveText('Pause')
    await pause.click()
    await expect(pause).toHaveText('Play')
    await expect.poll(async () => (await read(page)).audio.state).toBe('suspended')
    const before = await standing(page)
    await page.waitForTimeout(3_000)
    const after = await read(page)
    const counts = (now: typeof after) => [now.frame, now.audio.underruns, now.audio.overruns]
    const fill = (now: typeof after) => now.audio.written - now.audio.read
    const { reserve } = after.audio
    report({ stream: HAND_MADE, pausedAt: before.frame, standsAt: after.frame })
    report({ stream: HAND_MADE, fillPaused: fill(before), fillHeld: fill(after), reserve })
    expect(counts(after)).toEqual(counts(before))
    // The ring keeps its samples across the pause, at least the reserve, so Play plays at once.
    expect(fill(after)).toBe(fill(before))
    expect(fill(after)).toBeGreaterThanOrEqual(reserve)
    expect(after.paused).toBe(true)
    expect(after.audio.state).toBe('suspended')
    await expect(pause).toHaveText('Play')
    return after
  })

  await test.step('Play goes on from the held frame and reaches the same END', async () => {
    await playOn(page, held)
    // A pause leaves the frames the game plays as they were, so fast takes it to the same END.
    await page.getByLabel('Fast').check()
    const end = await finished(page, 180_000)
    report({ stream: HAND_MADE, unpaused, paused: end.finishedAt })
    expect(end.done).toBe(end.total)
    expect(end.finishedAt).toBe(unpaused)
  })
  expect(errors).toEqual([])
  expect(requests).toEqual([])
})

test('Start plays a replay picked during a run', async ({ page, baseURL }) => {
  test.setTimeout(300_000)
  const { errors, requests } = await openWithDump(page, baseURL)
  await startReplay(page, FIRST)
  await waitFor(page, (now) => now.frame > 60, 30_000)
  await startReplay(page, OTHER)
  await expect(pauseButton(page)).toHaveText('Pause')
  expect(errors).toEqual([])
  expect(requests).toEqual([])
})

test('a pick during a pause leaves the run paused, and Start plays the pick', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(300_000)
  const { errors, requests } = await openWithDump(page, baseURL)
  const pause = pauseButton(page)
  await startReplay(page, FIRST)
  await waitFor(page, (now) => now.frame > 60, 30_000)
  await pause.click()
  await expect(pause).toHaveText('Play')
  const held = await standing(page)
  await page.locator('#test-replay').selectOption(OTHER)
  await expect(page.locator('#panel-far')).toHaveText('Far side: Halbert Simpson')
  await page.waitForTimeout(2_000)
  const after = await read(page)
  expect([after.frame, after.paused]).toEqual([held.frame, true])
  await expect(pause).toHaveText('Play')

  await startReplay(page, OTHER)
  await expect(pause).toHaveText('Pause')
  expect((await read(page)).paused).toBe(false)
  // Start opens the sound again inside its click, so the new run plays with it.
  await expect.poll(async () => (await read(page)).audio.state).toBe('running')
  expect(errors).toEqual([])
  expect(requests).toEqual([])
})

// #90 D4, #129: Play asks for the sound again. A refusal writes the running line with its reason;
// while the page shows another pick, the line keeps "Picked …" for the next Start and adds that
// the run plays on without sound.
test('a Play refused its sound keeps the pick made during the pause and names the silent run', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(300_000)
  await page.addInitScript(REFUSING_AUDIO)
  const { errors, requests } = await openWithDump(page, baseURL)
  const pause = pauseButton(page)
  const line = page.getByRole('status')
  await startReplay(page, FIRST)
  await waitFor(page, (now) => now.frame > 60, 30_000)
  await pause.click()
  await expect(pause).toHaveText('Play')
  // Without a pick, the refused Play says so.
  await pause.click()
  await expect(line).toHaveText(
    `Running ${labelOf(FIRST)}. It plays without sound: the audio did not resume.`,
  )
  await pause.click()
  await expect(pause).toHaveText('Play')
  await page.locator('#test-replay').selectOption(OTHER)
  const picked = `Picked ${labelOf(OTHER)}. Press Start to play it.`
  await expect(line).toHaveText(picked)
  await pause.click()
  await expect(pause).toHaveText('Pause')
  await expect.poll(async () => (await read(page)).paused).toBe(false)
  await expect(line).toHaveText(
    `${picked} ${labelOf(FIRST)} plays on without sound: the audio did not resume.`,
  )
  expect(errors).toEqual([])
  expect(requests).toEqual([])
})

/** What the page's window offers to `page.evaluate`; the e2e compiles without the DOM types. */
interface PageWindow {
  document: { activeElement: { blur(): void } | null }
}

test('Space pauses the run a click on Start began, toggles on the body and through the button, and leaves a radio its own use', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(300_000)
  const { errors, requests } = await openWithDump(page, baseURL)
  const pause = pauseButton(page)
  const paused = async () => (await read(page)).paused
  await expect(page.getByLabel('1x')).toBeChecked()
  await startReplay(page, FIRST)
  await waitFor(page, (now) => now.frame > 60, 30_000)
  const before = await read(page)

  // The mouse click leaves the focus on Start, and the run's begin moves it to Pause (S5-17), so
  // Space pauses the run instead of starting it over.
  await page.keyboard.press('Space')
  await expect.poll(paused).toBe(true)
  const held = await standing(page)
  report({ stream: FIRST, spaceAfterStartAt: before.frame, standsAt: held.frame })
  expect(held.frame).toBeGreaterThanOrEqual(before.frame)
  expect(held.runs).toEqual(before.runs)
  await expect(pause).toBeFocused()
  await page.keyboard.press('Space')
  await expect.poll(paused).toBe(false)

  // With no focus the key goes to the body.
  await page.evaluate(() => {
    ;(globalThis as unknown as PageWindow).document.activeElement?.blur()
  })
  await page.keyboard.press('Space')
  await expect.poll(paused).toBe(true)
  await page.keyboard.press('Space')
  await expect.poll(paused).toBe(false)

  await pause.focus()
  await page.keyboard.press('Space')
  await expect.poll(paused).toBe(true)
  await expect(pause).toHaveText('Play')

  const twice = page.getByLabel('2x')
  await twice.focus()
  await page.keyboard.press('Space')
  await expect(twice).toBeChecked()
  await expect.poll(async () => (await read(page)).speed).toBe('2x')
  expect(await paused()).toBe(true)
  await expect(pause).toHaveText('Play')
  expect(errors).toEqual([])
  expect(requests).toEqual([])
})
