// A replay from a saved file in the viewer at / (#56): each kind the reader knows, built from the
// test fixture as Showdown saves it, fills the list as the same replay loaded by link does. The
// file stays in the tab, so the link's request to Showdown is the only one that leaves the page,
// and a route answers it from the fixture. On a phone-wide screen, the longest replay ID the
// reader takes wraps in the status line, its detail and the summary, which names the replay by its
// label (#90). The box around the file field takes a dropped file as the field takes a picked one,
// and no drop beside it opens the file in place of the page (#242). With DROP_PICTURES set to a
// folder, the drop spec writes a picture of the page there, at 1280 px with a file over the box.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'

import { REPO_DIR } from '../scripts/rom-paths.ts'
import { readReplay } from '../src/script/replay.ts'
import { LONGEST_REPLAY_ID } from '../src/script/replay-id.ts'
import { downloadedFile, jsonFile, rawLog, replayPage } from '../src/script/saved-replay-testing.ts'
import { replayLabel } from '../src/web/label.ts'
import { dragOf } from './drag.ts'
import { labelOf, notShownList, scrollWidth } from './page-text.ts'
import { guardRequests } from './requests.ts'
import { loadReplay, routeShowdown, showdownUrl } from './showdown.ts'

const FIRST = 'smogtours-gen3ou-994052'
/** The visitor line for a file that holds no replay (#59). */
const FILE_LINE =
  'This file holds no Showdown replay. The viewer reads a replay saved with "Download replay", ' +
  "a saved replay page, a battle log, or a replay's JSON file."
const OTHER = 'smogtours-gen3ou-994086'
const UNREAD = 'The page could not read this file. Pick or drop one replay file, not a folder.'
const PICTURES = process.env.DROP_PICTURES
const FIRST_LABEL = labelOf(FIRST)
const REPLAY = readReplay(
  JSON.parse(readFileSync(join(REPO_DIR, 'test', 'fixtures', 'replays', `${FIRST}.json`), 'utf8')),
)

interface SavedFile {
  readonly name: string
  readonly mimeType: string
  readonly text: string
}

const DOWNLOADED: SavedFile = {
  name: `${FIRST}.html`,
  mimeType: 'text/html',
  text: downloadedFile(REPLAY),
}

// The raw log takes its id from the file name, so its name is the replay's id.
const FILES: readonly SavedFile[] = [
  DOWNLOADED,
  { name: 'Replay page.html', mimeType: 'text/html', text: replayPage(REPLAY) },
  { name: `${FIRST}.log`, mimeType: 'text/plain', text: rawLog(REPLAY) },
  { name: `${FIRST}.json`, mimeType: 'application/json', text: jsonFile(REPLAY) },
]

async function pickFile(page: Page, file: SavedFile): Promise<void> {
  await page.locator('#replay-file').setInputFiles({
    name: file.name,
    mimeType: file.mimeType,
    buffer: Buffer.from(file.text),
  })
}

test('each kind of saved file fills the list as the replay loaded by link does', async ({
  page,
  baseURL,
}) => {
  const notSameOriginGets = await guardRequests(page, baseURL)
  await routeShowdown(page, FIRST)
  await page.goto('/')
  const status = page.getByRole('status')
  const testReplay = page.locator('#test-replay')
  await expect(page.locator('#replay-summary')).toHaveText(FIRST_LABEL)

  await loadReplay(page, `https://replay.pokemonshowdown.com/${FIRST}`)
  await expect(status).toHaveText(`Picked ${FIRST_LABEL}. Press Start to play it.`)
  const byLink = await notShownList(page)
  expect(byLink.rows.length).toBeGreaterThan(0)

  for (const file of FILES) {
    // A pick between the files changes the status, so each file's own line shows.
    await testReplay.selectOption(OTHER)
    await expect(status).toHaveText(`Picked ${labelOf(OTHER)}. Press Start to play it.`)
    await pickFile(page, file)
    await expect(status, file.name).toHaveText(`Picked ${FIRST_LABEL}. Press Start to play it.`)
    await expect(testReplay, file.name).toHaveValue('')
    expect(await notShownList(page), file.name).toEqual(byLink)
  }
  expect(notSameOriginGets).toEqual([`GET ${showdownUrl(FIRST)}`])
})

test('a file of no kind the viewer reads gets its line and leaves the list on the replay the page holds', async ({
  page,
  baseURL,
}) => {
  const notSameOriginGets = await guardRequests(page, baseURL)
  await page.goto('/')
  const status = page.getByRole('status')
  await expect(page.locator('#replay-summary')).toHaveText(FIRST_LABEL)
  const before = await notShownList(page)

  await pickFile(page, { name: 'notes.txt', mimeType: 'text/plain', text: 'Bring snacks.\n' })
  // No dump yet, so Start plays nothing and the line names no pick (#129).
  await expect(status).toHaveText(FILE_LINE)
  await expect(page.locator('#status-detail')).toHaveText(
    /^Could not read the replay file notes\.txt: /,
  )
  await expect(page.locator('#report')).toBeHidden()
  expect(await notShownList(page)).toEqual(before)
  await expect(page.locator('#test-replay')).toHaveValue(FIRST)

  // A file name with markup shows as text under "Details" (#59): the page writes no line as HTML.
  const marked = '<img id=injected src=x>.txt'
  await pickFile(page, { name: marked, mimeType: 'text/plain', text: 'Bring snacks.\n' })
  await expect(page.locator('#status-detail')).toContainText(
    `Could not read the replay file ${marked}: `,
  )
  await expect(page.locator('#injected')).toHaveCount(0)

  // The input forgets each file it read, so the same file picked again fires a change.
  await pickFile(page, DOWNLOADED)
  await expect(status).toHaveText(`Picked ${FIRST_LABEL}. Press Start to play it.`)
  await expect(page.locator('#replay-file')).toHaveValue('')
  expect(notSameOriginGets).toEqual([])
})

test.describe('a file dragged onto the page', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('is read as a picked one from the box, which shows that it hangs there', async ({
    page,
    baseURL,
  }, info) => {
    const notSameOriginGets = await guardRequests(page, baseURL)
    await page.goto('/')
    const status = page.getByRole('status')
    const summary = page.locator('#replay-summary')
    await expect(summary).toHaveText(FIRST_LABEL)
    await page.locator('#test-replay').selectOption(OTHER)
    await expect(summary).toHaveText(labelOf(OTHER))

    const saved = info.outputPath('saved.html')
    writeFileSync(saved, DOWNLOADED.text)
    const box = page.locator('#replay-drop')
    await expect(box).toHaveCSS('border-top-style', 'dashed')
    const drag = await dragOf(page, saved)
    await drag.over('#replay-drop')
    await expect(box).toHaveClass(/\bfile-over\b/)
    await expect(box).toHaveCSS('border-top-style', 'solid')
    if (PICTURES !== undefined) {
      mkdirSync(PICTURES, { recursive: true })
      await page.screenshot({ path: join(PICTURES, 'viewer-drop.png') })
    }
    await drag.drop('#replay-drop')
    await expect(box).not.toHaveClass(/\bfile-over\b/)
    await expect(status).toHaveText(`Picked ${FIRST_LABEL}. Press Start to play it.`)
    await expect(summary).toHaveText(FIRST_LABEL)

    const folder = info.outputPath('a-folder')
    mkdirSync(folder)
    writeFileSync(join(folder, 'saved.html'), DOWNLOADED.text)
    const dragged = await dragOf(page, folder)
    await dragged.over('#replay-drop')
    await dragged.drop('#replay-drop')
    await expect(status).toHaveText(UNREAD)
    await expect(summary).toHaveText(FIRST_LABEL)
    expect(notSameOriginGets).toEqual([])
  })

  test('beside the box leaves the page as it is', async ({ page }, info) => {
    await page.goto('/')
    await expect(page.locator('#replay-summary')).toHaveText(FIRST_LABEL)
    // The window hears the drag last: by then the page has claimed it, or the browser opens it.
    await page.evaluate(
      `window.addEventListener('dragover', (event) => { window.claimed = event.defaultPrevented })`,
    )
    const saved = info.outputPath('saved.html')
    writeFileSync(saved, DOWNLOADED.text)
    const drag = await dragOf(page, saved)
    await drag.over('h1')
    await expect.poll(() => page.evaluate<boolean>('window.claimed')).toBe(true)
    await drag.drop('h1')
    await expect(page.locator('#replay-summary')).toHaveText(FIRST_LABEL)
    expect(await page.evaluate<boolean>('window.claimed')).toBe(true)
  })
})

test.describe('on a phone-wide screen', () => {
  const WIDTH = 360
  test.use({ viewport: { width: WIDTH, height: 740 } })

  test('a file with the longest replay ID the reader takes wraps its lines', async ({
    page,
    baseURL,
  }) => {
    const notSameOriginGets = await guardRequests(page, baseURL)
    const id = 'w'.repeat(LONGEST_REPLAY_ID)
    await page.goto('/')
    await expect(page.locator('#replay-summary')).toHaveText(FIRST_LABEL)

    const text = downloadedFile({ ...REPLAY, id })
    await pickFile(page, { name: 'long.html', mimeType: 'text/html', text })
    await expect(page.getByRole('status')).toHaveText(
      `Picked ${replayLabel(id, REPLAY)}. Press Start to play it.`,
    )
    await expect(page.locator('#replay-summary')).toHaveText(replayLabel(id, REPLAY))
    expect(await scrollWidth(page)).toBeLessThanOrEqual(WIDTH)

    // "Details" holds the failed file's words (#59) beside the replay's counts (#90).
    await pickFile(page, { name: `${id}.txt`, mimeType: 'text/plain', text: 'Bring snacks.\n' })
    await expect(page.locator('#status-detail')).toHaveText(
      new RegExp(`^Could not read the replay file ${id}\\.txt: `),
    )
    await page.locator('#details summary').click()
    await expect(page.locator('#status-detail')).toBeVisible()
    expect(await scrollWidth(page)).toBeLessThanOrEqual(WIDTH)
    expect(notSameOriginGets).toEqual([])
  })
})
