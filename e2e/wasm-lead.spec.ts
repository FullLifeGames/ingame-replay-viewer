// A wrong lead in the browser (#232). The page's lead (LEAD_SECONDS in src/web/wasm/clock.ts) shows
// only when the game falls behind its grant, so the test makes it fall behind: it holds the page's
// grants back from the game for 1.2 s in a window of its asks (asks.ts). The page goes on asking,
// and each ask is logged with the frame the game stands at. The page's own part is then judged
// alone (judgePage, scripts/web-pace.ts), which no load moves: a lead too short or too long
// puts it outside its band. The game's pace and its sound are wasm-play.spec.ts's. It skips without
// the user's US Emerald or the build outputs, and only numbers leave it.
import { expect, test } from '@playwright/test'

import { sumAsks } from '../scripts/web-asks.ts'
import { judgePage } from '../scripts/web-pace.ts'
import { WASM_BUILD_STEPS } from '../scripts/wasm-link.ts'
import { holdGrants, takeAsks, watchAsks } from './asks.ts'
import {
  DUMP,
  HAND_MADE,
  handMadeBytes,
  missingForModule,
  playStream,
  report,
  waitFor,
} from './wasm-hook.ts'

/** How long the grants are held back: past the lead of half a second and the second the clock owes. */
const HOLD_MS = 1200
/** The frames the game must be behind at least, half a second at 1x, for the lead to have told. */
const BEHIND = 30

test.use({ launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } })

test('the page keeps its own pace through a game that falls behind', async ({ page }) => {
  const missing = missingForModule()
  test.skip(
    missing.length > 0,
    `missing ${missing.join(', ')}; run ${WASM_BUILD_STEPS}, or set IRV_BASE_ROM`,
  )
  test.setTimeout(300_000)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const handMade = await handMadeBytes()
  await watchAsks(page)

  await page.goto('/')
  await page.getByLabel('Your US Emerald (stays in this tab)').setInputFiles(DUMP)
  await playStream(page, HAND_MADE, handMade)
  await waitFor(page, (now) => now.frame > 0, 180_000)
  await page.waitForTimeout(2_000)
  await takeAsks(page)
  await page.waitForTimeout(1_000)
  await holdGrants(page, HOLD_MS)
  await page.waitForTimeout(4_000)
  const { asks } = await takeAsks(page)

  const sums = sumAsks(asks, 1)
  const { pace, passes, line } = judgePage(sums)
  report({ stream: HAND_MADE, speed: '1x, grants held', pace, behind: sums.behind, line })
  // The page's band first: a short lead also leaves the game less far behind.
  expect(passes, line).toBe(true)
  expect(sums.behind, line).toBeGreaterThanOrEqual(BEHIND)
  expect(errors).toEqual([])
})
