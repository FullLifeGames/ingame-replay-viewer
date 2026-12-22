// "Watch from the other side" on both pages (#215): the panel, the team list and the "Not shown"
// list follow the side, and a Showdown link with ?p2 opens from player 2's side. With the dump and
// the module, a flip during a run starts it again at the same speed and turn (#217), and a flip
// during a pause stays paused. A route answers for Showdown, so no request leaves the machine.
import { expect, type Page, test } from '@playwright/test'

import { WASM_BUILD_STEPS } from '../scripts/wasm-link.ts'
import { labelOf, notShownList, startsWith } from './page-text.ts'
import { guardRequests } from './requests.ts'
import { loadReplay, routeShowdown, showdownUrl } from './showdown.ts'
import { DUMP, missingForModule, status, waitFor } from './wasm-hook.ts'

const GEN5 = 'smogtours-gen5ou-862240'
const RATED = 'gen5ou-2718717830'
const LINK = `https://replay.pokemonshowdown.com/${GEN5}?p2`
const P1 = 'tizio potente ao'
const P2 = 'Monai'

const button = (page: Page) => page.getByRole('button', { name: 'Watch from the other side' })

/** What the viewer shows by side: the panel's two names, both team lists and the list below. */
async function sides(page: Page) {
  return {
    panel: await page.locator('#panel p').allInnerTexts(),
    teams: {
      far: await page.locator('#teams-far-members li').allInnerTexts(),
      near: await page.locator('#teams-near-members li').allInnerTexts(),
    },
    list: await notShownList(page),
  }
}

async function expectNear(page: Page, near: string, far: string): Promise<void> {
  await expect(page.locator('#panel-near')).toHaveText(`Near side: ${near}`)
  await expect(page.locator('#panel-far')).toHaveText(`Far side: ${far}`)
  await expect(page.locator('#teams-near')).toHaveText(`Near side: ${near}`)
  await expect(page.locator('#teams-far')).toHaveText(`Far side: ${far}`)
}

test('the viewer shows the other side, as a link with ?p2 does', async ({ page, baseURL }) => {
  const requests = await guardRequests(page, baseURL)
  await routeShowdown(page, GEN5)
  await page.goto('/')
  await page.getByLabel('Example replay').selectOption(GEN5)
  await expectNear(page, P1, P2)
  const first = await sides(page)

  await button(page).click()
  await expectNear(page, P2, P1)
  await expect(page.getByRole('status')).toHaveText(
    `Picked ${labelOf(GEN5)}, seen from ${P2}'s side. Press Start to play it.`,
  )
  const flipped = await sides(page)
  expect(flipped.teams).toEqual({ far: first.teams.near, near: first.teams.far })

  await button(page).click()
  await expectNear(page, P1, P2)
  expect(await sides(page)).toEqual(first)
  // Neither flip asked Showdown, or anything but the page's own server.
  expect(requests).toEqual([])

  await loadReplay(page, LINK)
  await expectNear(page, P2, P1)
  expect(await sides(page)).toEqual(flipped)
  await button(page).click()
  await expectNear(page, P1, P2)
  expect(requests).toEqual([`GET ${showdownUrl(GEN5)}`])
})

// The emulator page has no panel and no team list: its line names the near player.
test('the emulator page shows the other side, and a link with ?p2 opens there', async ({
  page,
  baseURL,
}) => {
  const requests = await guardRequests(page, baseURL)
  await routeShowdown(page, GEN5)
  await page.goto('/emulator.html')
  await page.getByLabel('Example replay').selectOption(GEN5)
  await expect(page.locator('#replay-summary')).toHaveText(labelOf(GEN5))
  const line = page.getByRole('status')
  const seenFrom = (name: string) =>
    `Picked ${labelOf(GEN5)}, seen from ${name}'s side. Press Start to play it.`

  await button(page).click()
  await expect(line).toHaveText(seenFrom(P2))
  const flipped = await notShownList(page)
  await loadReplay(page, LINK)
  await expect(line).toHaveText(`Picked ${labelOf(GEN5)}. Press Start to play it.`)
  expect(await notShownList(page)).toEqual(flipped)
  await button(page).click()
  await expect(line).toHaveText(seenFrom(P1))
  expect(requests).toEqual([`GET ${showdownUrl(GEN5)}`])
})

test('the emulator page says the ratings in its line for the picked replay', async ({
  page,
  baseURL,
}) => {
  const requests = await guardRequests(page, baseURL)
  await page.goto('/emulator.html')
  const line = page.getByRole('status')
  const ratings = 'Ratings: isolatedstar 1336, abc2158 1289.'

  await page.getByLabel('Example replay').selectOption(RATED)
  await expect(line).toHaveText(`Picked ${labelOf(RATED)}. ${ratings} Press Start to play it.`)
  await button(page).click()
  await expect(line).toHaveText(
    `Picked ${labelOf(RATED)}, seen from abc2158's side. ${ratings} Press Start to play it.`,
  )
  // A tournament game has no ratings, and no sentence.
  await page.getByLabel('Example replay').selectOption(GEN5)
  await expect(line).toHaveText(`Picked ${labelOf(GEN5)}. Press Start to play it.`)
  expect(requests).toEqual([])
})

test('a flip during a run or a pause starts the game again from the other side', async ({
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
  const line = page.getByRole('status')
  const running = startsWith(`Running ${labelOf(GEN5)}.`)
  // A flip once turn 1 began goes to the turn the game was in.
  const turned = startsWith(`Running ${labelOf(GEN5)} from turn `)
  const pause = page.locator('#pause')
  await page.getByLabel('Example replay').selectOption(GEN5)
  await page.getByLabel('Your US Emerald (stays in this tab)').setInputFiles(DUMP)
  await expect(line).toHaveText(/^Your dump is US Emerald/, { timeout: 180_000 })
  await page.getByLabel('2x').check()
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(line).toHaveText(running)
  // At turn 1 both Pokémon are out.
  await waitFor(page, (run) => run.turn >= 1, 180_000)

  await button(page).click()
  await expectNear(page, P2, P1)
  await waitFor(page, (run) => run.runs.started === 2, 30_000, 200)
  expect(await status(page)).toMatchObject({ speed: '2x', paused: false, runs: { live: 1 } })
  await expect(line).toHaveText(turned)
  await expect(page.getByLabel('2x')).toBeChecked()
  await expect(pause).toBeFocused()
  await waitFor(page, (run) => run.turn >= 1, 180_000)
  await expect(page.locator('#panel-turn')).toHaveText(/^Turn \d+$/)

  await pause.click()
  await expect(pause).toHaveText('Play')
  await button(page).click()
  await expectNear(page, P1, P2)
  await waitFor(page, (run) => run.runs.started === 3, 30_000, 200)
  expect(await status(page)).toMatchObject({ speed: '2x', paused: true, runs: { live: 1 } })
  await expect(pause).toHaveText('Play')
  // The paused game holds the turn's first picture, so the panel tells the turn, not the game.
  await expect(page.locator('#panel-turn')).toHaveText(/^Turn \d+$/, { timeout: 180_000 })
  expect(errors).toEqual([])
  expect(requests).toEqual([])
})
